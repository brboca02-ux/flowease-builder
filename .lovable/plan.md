

# Plano — Piloto Automático Real para o Acelera IA

Diagnóstico aceito integralmente. O plano anterior era handoff bonito; este é arquitetura. Tudo abaixo é executável dentro do stack atual (TanStack Start + Lovable Cloud), sem dependências novas e sem quebrar fluxos existentes (drafts, AutoPilot, Make.com, Trend Scanner).

---

## 1. Modelo de dados — fundações persistentes

### 1.1 Migração SQL nova: `creative_drafts` + `creative_jobs` + `creative_job_items` + `creative_job_logs`

```sql
-- bases reaproveitáveis (origem do seed para o lote)
create table public.creative_drafts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  source_post_id  uuid references public.instagram_posts(id) on delete set null,
  origin_screen   text not null check (origin_screen in ('rascunho','aprovacao','tendencia','manual','autopilot')),
  product_info    text not null,
  base_prompt     text not null default '',
  reference_image_url text,
  variations      text[] not null default '{}',
  count           smallint not null default 12 check (count between 1 and 48),
  status          text not null default 'ready' check (status in ('ready','consumed','expired','archived')),
  consumed_at     timestamptz,
  consumed_by_job uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- jobs orquestrados (substituem o "start" volátil)
create table public.creative_jobs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  draft_id        uuid references public.creative_drafts(id) on delete set null,
  idempotency_key text not null,
  status          text not null default 'queued'
    check (status in ('queued','processing','partial_success','completed','failed','cancelled')),
  total           smallint not null,
  done            smallint not null default 0,
  failed          smallint not null default 0,
  prompt_version  text not null,
  layout_spec     jsonb not null default '{}',
  error_code      text,
  error_message   text,
  started_at      timestamptz,
  finished_at     timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

-- itens individuais (1 por slot do lote)
create table public.creative_job_items (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.creative_jobs(id) on delete cascade,
  user_id       uuid not null,
  slot_index    smallint not null,
  variation     text,
  prompt        text not null,
  status        text not null default 'queued'
    check (status in ('queued','processing','done','error','skipped')),
  attempts      smallint not null default 0,
  image_url     text,
  error_code    text,
  error_message text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (job_id, slot_index)
);

-- trilha de auditoria (inclui retomadas e conflitos)
create table public.creative_job_logs (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid references public.creative_jobs(id) on delete cascade,
  draft_id   uuid references public.creative_drafts(id) on delete cascade,
  user_id    uuid not null,
  event      text not null,   -- draft_created, draft_loaded, draft_conflict, recovery_used, batch_started, item_failed, batch_completed...
  payload    jsonb not null default '{}',
  created_at timestamptz not null default now()
);
```

- RLS `auth.uid() = user_id` em todas (select/insert/update/delete) — espelha o padrão do projeto.
- Triggers `set_updated_at` reaproveitam função existente.
- Trigger `consumed_at`/`consumed_by_job` quando `creative_jobs` muda para `processing`.
- Index: `creative_jobs(user_id, status, created_at DESC)`, `creative_drafts(user_id, status, updated_at DESC)`, `creative_job_items(job_id, slot_index)`.
- Realtime habilitado em `creative_jobs` e `creative_job_items` (substitui o fallback frágil do `acelera_creatives`).
- Tabela `acelera_creatives` antiga **fica como histórico**; nova rota grava em `creative_job_items` e migra leituras gradualmente — sem breaking changes.

### 1.2 View de "bases recomendadas"

```sql
create or replace view public.recommended_bases as
select
  p.id, p.user_id, p.title, p.caption, p.content_category, p.post_type,
  p.status, p.scheduled_at, p.posted_at, p.quality_score, p.created_at,
  -- score composto (recência + qualidade + caption utilizável + status válido)
  (
    coalesce(p.quality_score,50)::float * 0.40
    + (case when length(coalesce(p.caption,'')) between 80 and 800 then 25 else 5 end)
    + (case when p.status = 'posted' then 25
            when p.status = 'scheduled' then 15
            when p.status = 'awaiting_confirmation' then 5 else 0 end)
    + greatest(0, 30 - extract(epoch from (now() - coalesce(p.posted_at, p.scheduled_at, p.created_at))) / 86400)
  ) as recommendation_score
from public.instagram_posts p
where p.status in ('posted','scheduled')   -- "awaiting_confirmation" SAI: não é aprovado
  and length(coalesce(p.caption,'')) >= 40;
```

Resolve o ponto 2.1.7 (semântica torta) e o ponto P1.6 (ranking real).

---

## 2. Camada de servidor — orquestração de verdade

### 2.1 Server functions (`createServerFn`) em `src/lib/creative-jobs.functions.ts`

| Função | Método | Uso |
|---|---|---|
| `createCreativeDraft` | POST | grava `creative_drafts`, retorna `id` (substitui sessionStorage) |
| `getCreativeDraft` | GET | busca por id, valida posse e expiração |
| `listRecommendedBases` | GET | lê `recommended_bases` ordenado por score, limite 24 |
| `startCreativeJob` | POST | cria `creative_jobs` + N `creative_job_items` em transação, com `idempotency_key` derivada de `draft_id + hash(prompt+variations+count)` |
| `cancelCreativeJob` | POST | marca `status='cancelled'`, aborta itens `queued` |
| `retryCreativeJobItem` | POST | um único slot, sem regerar lote |
| `getJobWithItems` | GET | hidrata painel ativo |

Todas com `requireSupabaseAuth`, validação Zod e logs em `creative_job_logs`.

### 2.2 Server route SSE: `src/routes/api/acelera/job.$jobId.stream.ts`

Substitui `/api/acelera/generate-batch` (que misturava criação + execução + stream).

- `GET` autenticado por cookie de sessão.
- Lê job + itens, dispara worker interno com **semáforo de 4** concorrentes.
- Cada item: chama Lovable AI Gateway (`google/gemini-2.5-flash-image`) com prompt sanitizado, faz upload no bucket `acelera-creatives`, atualiza `creative_job_items` e emite SSE.
- **Retry inteligente:** 429 → backoff 30s + 1 retry; 402 → falha imediata e marca job `failed` com `error_code='PAYMENT_REQUIRED'`; timeout → retry 1x.
- **Idempotência:** se o job já está `processing` em outro stream, novo cliente apenas se conecta ao realtime (não duplica execução).
- Heartbeat a cada 15s (`event: ping`) para manter conexão viva.
- Ao terminar: `status='completed'` ou `'partial_success'` (se houver item em erro) ou `'failed'` (se 100% falhou).

### 2.3 Edge function de retomada `creative-job-resumer`

- Cron a cada 2 minutos via `pg_cron` + `pg_net` para `/api/public/hooks/resume-stuck-jobs`.
- Pega jobs `processing` sem update há > 90s, requeue itens travados, log em `creative_job_logs`.
- Resolve o risco alto #1 (perda silenciosa) e #4 (falha invisível).

---

## 3. Front-end — produto, não atalho

### 3.1 Botão DSV no `SuggestionsCard.tsx` (imagem 2)

Substitui o handoff sessionStorage por **draft persistido**:

```text
[Gerar 1 imagem agora]                ← ação rápida (já existe)
─────────────────────────────────────
[ ★ Abrir lote avançado com este copy ]   ← ação avançada
   12 variações · usa este post como base
```

Hierarquia cognitiva clara (resolve 2.1.2):
- **Ação rápida:** botão padrão dourado simples, single-shot, resposta imediata.
- **Ação avançada:** card-button maior com micro-comparação ("1 imagem agora vs 12 variações"), separador `border-t` e label "AÇÃO AVANÇADA" em mono uppercase.

Comportamento ao clicar:
1. Chama `createCreativeDraft({ source_post_id, product_info: sanitize(title+caption), base_prompt: derive(post), origin_screen: 'rascunho' })`.
2. Recebe `draft_id`.
3. Navega `useNavigate()` para `/agenda/acelera-ia` com search param `?draft=<id>`.
4. Toast confirma + **chip persistente** aparece no destino (não some em 4s).

Sanitização de `product_info`:
- Rejeita caption < 40 chars → toast "Caption curta — abra o editor antes".
- Remove emojis duplicados, hashtags soltas, links nus.
- Score mínimo de qualidade (reaproveita `scoreCaption`).
- Se title vazio, usa primeira frase da caption.

### 3.2 Painel Acelera IA — refator

#### 3.2.1 Hidratação por draft id (substitui sessionStorage)

`AceleraIAPanel.tsx` lê `?draft` via `Route.useSearch()`:
- Se presente: `useQuery(getCreativeDraft)` → popula campos.
- **Modal de conflito** (não `confirm()`) se já houver setup em andamento:
  ```
  ┌─ Carregar nova base? ──────────────────────────┐
  │ Você tem um setup ativo:                       │
  │   "Defesa contra Superendividamento" (12 imgs) │
  │                                                │
  │ A base recebida do rascunho é:                 │
  │   "Como negociar dívidas em 48h"               │
  │                                                │
  │  [ Substituir ]  [ Mesclar ]  [ Manter atual ] │
  └────────────────────────────────────────────────┘
  ```

#### 3.2.2 Chip persistente de base ativa

Logo abaixo do header do painel, sempre visível enquanto houver draft ativo:

```
┌─ Base ativa ───────────────────────────────────────────┐
│ 📌 Post "Defesa contra superendividamento"             │
│    categoria: educacional · carregado há 2 min         │
│    [Trocar base] [Ver origem ↗] [Limpar]               │
└────────────────────────────────────────────────────────┘
```

Resolve 2.2.2 (origem invisível) e P0.5.

#### 3.2.3 Fileira "Bases recomendadas" (substitui "Aprovados recentes")

Renomeada e regrabada. Renderizada na coluna direita, **acima** dos toggles de variações (não na área amarela vazia da imagem 1 — aquela área agora hospeda o **chip de base ativa** e o botão **"Adicionar imagem de referência"** com hint visual destacado, resolvendo o vazio sem encher de scroll horizontal).

Componente novo `RecommendedBasesPanel.tsx`:
- Layout **grid 2x2** em desktop (não scroll horizontal — resolve 2.1.6), scroll apenas em mobile.
- Cada card mostra **agora**:
  - Status colorido + categoria
  - Headline completa (2 linhas, não truncada agressivamente)
  - **2 primeiras linhas da caption** (resolve 2.1.5)
  - Quality score como mini-bar dourado
  - Data relativa ("há 3 dias")
  - Hover/click → `RecommendedBasePreviewModal` com caption inteira + ação "Usar como base"
- Estados: `loading` (skeleton), `empty` (CTA "Aprove ou publique posts para alimentar o ranking"), `error` (com botão "Tentar novamente"), `ranking-low` (alerta "Suas melhores bases ainda têm score baixo — refine copy").
- Botão "Ver todas (24)" abre drawer lateral com lista completa + filtros (categoria, status, data).

#### 3.2.4 Botão de geração — fluxo P0.2

Atual: `start({...})` chama SSE direto.
Novo:
1. `startCreativeJob({ draft_id, prompt_version: 'v2', layout_spec })` → cria job + items + retorna `job_id`.
2. UI navega para estado `active` com `job_id` na URL: `/agenda/acelera-ia/job/$jobId`.
3. Componente abre EventSource em `/api/acelera/job/<jobId>/stream`.
4. **Refresh da página retoma o job** (lê `creative_job_items` + reconecta stream).

### 3.3 Dashboard de jobs (P0.2 + P1.8)

Nova rota `src/routes/agenda.acelera-ia.historico.tsx`:
- Tabela de jobs com filtros (status, data, origem).
- Click → drawer com timeline de eventos do `creative_job_logs`, métricas (taxa de sucesso, retries, latência média), e ações:
  - `Reabrir` (carrega como novo draft com mesma base)
  - `Retry items falhos` (chama `retryCreativeJobItem` em lote)
  - `Exportar como ZIP` (já existente, mantido)

Sub-aba na rota `/agenda/acelera-ia` com tabs: **Novo Lote** | **Em andamento** | **Histórico**.

### 3.4 Tratamento de estados críticos (resolve 2.2.3)

Cada superfície ganha matriz explícita: `idle` · `loading` · `empty` · `error` · `partial` · `recovering` · `cancelled`. Implementado via discriminated union em cada hook (`useCreativeJob`, `useRecommendedBases`, `useCreativeDraft`).

### 3.5 Analytics (P1.8)

Hook `useCreativeAnalytics` que dispara `INSERT` em `creative_job_logs` (eventos do front também são auditáveis):
`click_generate_now`, `click_send_to_acelera`, `draft_created`, `draft_loaded`, `draft_conflict`, `batch_started`, `batch_completed`, `batch_failed`, `recovery_used`, `base_recommended_clicked`, `base_recommended_used`, `idempotency_key_collision`.

---

## 4. Arquivos afetados

**Novos (12):**
- `supabase/migrations/<timestamp>_creative_jobs_system.sql`
- `src/lib/creative-jobs.functions.ts` (server functions)
- `src/lib/creative-jobs-api.ts` (hooks client)
- `src/lib/creative-prompt-builder.ts` (sanitização + versionamento de prompt)
- `src/routes/api/acelera/job.$jobId.stream.ts` (SSE worker)
- `src/routes/api/public/hooks/resume-stuck-jobs.ts` (cron de retomada)
- `src/routes/agenda.acelera-ia.historico.tsx`
- `src/routes/agenda.acelera-ia.job.$jobId.tsx`
- `src/components/acelera/RecommendedBasesPanel.tsx`
- `src/components/acelera/RecommendedBasePreviewModal.tsx`
- `src/components/acelera/ActiveBaseChip.tsx`
- `src/components/acelera/DraftConflictModal.tsx`
- `src/components/acelera/JobsHistoryTable.tsx`
- `src/components/acelera/JobTimelineDrawer.tsx`

**Editados (5):**
- `src/components/agenda/SuggestionsCard.tsx` — hierarquia rápida vs avançada + draft persistido
- `src/components/acelera/AceleraIAPanel.tsx` — hidratação por `?draft`, chip ativo, modal conflito, novo fluxo `startCreativeJob`
- `src/components/acelera/AceleraIAPanel.tsx` — tabs Novo/Andamento/Histórico
- `src/lib/acelera-api.ts` — deprecate `useAceleraBatch` (mantido para compat) e expõe novo `useCreativeJobStream`
- `src/routes/agenda.tsx` — sub-tabs do Acelera IA

**Sem mudanças:** `acelera_creatives` (mantida como histórico legado), AutoPilot, Make.com, Trend Scanner, Buffer, fluxos de drafts/aprovação/agenda.

---

## 5. Mapa de problemas → solução

| Problema do diagnóstico | Tratado em |
|---|---|
| 2.1.1 promessa mal enquadrada | 3.1 nova copy + ação avançada |
| 2.1.2 CTAs competindo | 3.1 hierarquia rápida vs avançada |
| 2.1.3 fluxo só por toast | 3.2.2 chip persistente + 3.3 timeline |
| 2.1.4 `confirm()` antipremium | 3.2.1 `DraftConflictModal` |
| 2.1.5 cards fracos | 3.2.3 caption preview + score + modal |
| 2.1.6 scroll horizontal | 3.2.3 grid 2x2 + drawer "ver todas" |
| 2.1.7 semântica "aprovados" | 1.2 view + 3.2.3 renomeação |
| 2.2.1 brilho excessivo | 3.1 ação avançada usa contorno + label, não glow extra |
| 2.2.2 origem invisível | 3.2.2 chip persistente |
| 2.2.3 estados críticos | 3.4 matriz explícita |
| 2.3.1 sessionStorage frágil | 1.1 `creative_drafts` + 3.1 navegação por id |
| 2.3.2 integridade do dado | 3.1 sanitização + score mínimo |
| 2.3.3 sem persistência | 1.1 jobs persistidos |
| 2.3.4 sem observabilidade | 1.1 `creative_job_logs` + 3.5 analytics |
| 2.3.5 listagem ≠ inteligência | 1.2 view com score composto |
| 2.4 buracos backend | 1.1 + 1.2 + 2.1 + 2.2 + 2.3 |
| Risco alto #1 perda silenciosa | 2.3 cron de retomada |
| Risco alto #2 duplicação | 2.1 `idempotency_key` único |
| Risco alto #3 inconsistência UI/exec | 3.2.4 URL com job_id + realtime |
| Risco alto #4 edge cases | 3.4 matriz de estados |
| Risco alto #5 métrica falsa | 3.5 eventos de batch_completed real |

---

## 6. Sem custos novos, sem dependências novas

- Lovable AI Gateway: já habilitado (créditos só por imagem gerada).
- Supabase: dentro da quota Lovable Cloud (4 tabelas pequenas, view, realtime).
- pg_cron + pg_net: já em uso.
- Sem npm packages adicionais.
- Migração reversível (`drop` em ordem inversa) e rota legada `/api/acelera/generate-batch` permanece por 1 versão para back-compat antes de remover.

