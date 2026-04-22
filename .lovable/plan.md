

# Settings Premium V2 — Centro de Controle DSV (Final)

Plano consolidado com todas as melhorias do assessor. Implementação em 7 etapas atômicas, cada uma entrega valor independente.

---

## Schema (migration única)

```sql
-- 1. auto_pilot_config (1 linha por user)
CREATE TABLE public.auto_pilot_config (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  generation_day smallint NOT NULL DEFAULT 0 CHECK (generation_day BETWEEN 0 AND 6),
  generation_hour smallint NOT NULL DEFAULT 20 CHECK (generation_hour BETWEEN 0 AND 23),
  posts_per_day smallint NOT NULL DEFAULT 3 CHECK (posts_per_day BETWEEN 1 AND 6),
  active_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5}',
  posting_times time[] NOT NULL DEFAULT '{08:00,12:00,18:00}',
  mix_educational smallint NOT NULL DEFAULT 40,
  mix_engagement smallint NOT NULL DEFAULT 30,
  mix_inspirational smallint NOT NULL DEFAULT 20,
  mix_sales smallint NOT NULL DEFAULT 10,
  locked_categories text[] NOT NULL DEFAULT '{}',  -- ['educational',...] travadas
  theme_anchor text,
  require_approval boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mix_sums_100 CHECK (mix_educational+mix_engagement+mix_inspirational+mix_sales = 100)
);

-- 2. instagram_posts: novas colunas
ALTER TABLE instagram_posts
  ADD COLUMN pending_approval boolean NOT NULL DEFAULT false,
  ADD COLUMN source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual','auto_pilot','template','manual_ai')),
  ADD COLUMN content_category text
    CHECK (content_category IN ('educational','engagement','inspirational','sales')),
  ADD COLUMN generation_metadata jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN previous_caption text,           -- p/ Antes/Depois no regenerate
  ADD COLUMN external_post_url text;          -- "Ver no Instagram" pós-Make

-- 3. user_content_profile: paleta + Instagram-safe
ALTER TABLE user_content_profile
  ADD COLUMN site_url text,
  ADD COLUMN brand_palette jsonb,             -- {primary,secondary,accent,bg,text}
  ADD COLUMN instagram_safe_palette jsonb,    -- {bg,text,cta} otimizada legibilidade
  ADD COLUMN site_analyzed_at timestamptz;

-- 4. autopilot_runs (log de execução p/ resiliência)
CREATE TABLE public.autopilot_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  triggered_by text NOT NULL CHECK (triggered_by IN ('cron','manual','lazy_check')),
  status text NOT NULL CHECK (status IN ('running','success','failed','partial')),
  posts_generated smallint NOT NULL DEFAULT 0,
  error_message text,
  duration_ms integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
ALTER TABLE autopilot_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users select own runs" ON autopilot_runs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Service inserts runs" ON autopilot_runs FOR INSERT WITH CHECK (true);

-- 5. Índice fila de aprovação rápida
CREATE INDEX idx_posts_pending_approval ON instagram_posts(user_id, scheduled_at)
  WHERE pending_approval = true;

-- 6. RLS auto_pilot_config + triggers updated_at
-- (sync com profiles.auto_pilot_enabled via trigger AFTER UPDATE)
```

---

## Etapa 1 — Site Import Inteligente (Bloco A)

**Edge function `analyze-site`** (`supabase/functions/analyze-site/index.ts`):
- Fetch HTML (timeout 8s, max 500KB), strip tags + extrai meta + 3000 chars + `<style>` inline + `<meta name="theme-color">`.
- Lovable AI (`google/gemini-3-flash-preview`) com **tool calling**:
  ```ts
  parameters: { niche, voice_tone, target_audience, signature_phrases[],
                suggested_hashtags[], local_market,
                brand_palette: {primary, secondary, accent, bg, text},
                instagram_safe_palette: {bg, text, cta}  // ⭐ otimizada contraste WCAG AA
              }
  ```
- **Failover JSON**: se parse falhar, retry 1× com "safe prompt" simplificado.
- **Fallback logo**: nova função `analyze-logo` aceita upload (Storage `post-media/logos/`), extrai paleta dominante via canvas pixel sampling (5 cores quantizadas) — server-side via `imagescript` ou client-side `<canvas>` + envio de hex.
- Trata 402/429 com mensagens claras.

**UI `SiteImportDialog.tsx`**:
- Input URL + botão "Analisar com IA" (loading 10–20s).
- **Diff inline**: cinza riscado → destacado, toggle `[Aplicar]` por campo.
- Paleta: 2 swatches lado a lado — "Marca original" vs "Otimizada Instagram (legibilidade WCAG AA)".
- Botão fallback: "Análise falhou? [Enviar logo]" → modal upload → extrai paleta da imagem.

---

## Etapa 2 — Sliders Magnéticos com Locks (Bloco B core)

**Component `ContentMixSlider.tsx`** (algoritmo prioridade reversa):

```ts
// Cores fixas:
educational  = #3B82F6 (azul)
engagement   = #10B981 (verde)
inspirational= #8B5CF6 (roxo)
sales        = #EF4444 (vermelho)

// Algoritmo ao mover slider X:
1. delta = newValue - oldValue
2. unlocked = categorias destravadas e ≠ X
3. Se unlocked.length === 0: bloqueia X no oldValue
4. total_unlocked = soma dos valores das destravadas
5. Para cada Y em unlocked (ordenado por prioridade reversa = MAIOR valor primeiro):
     proportion = Y.value / total_unlocked
     Y.newValue = max(0, Y.value - delta * proportion)
6. Ajuste rounding: força soma=100 adicionando residual no slider de maior valor
```

**Visual**:
- 4 sliders Radix com track colorido + ícone 🔒/🔓 toggle (max 3 travados).
- **Barra horizontal animada** (4 segmentos coloridos) com `framer-motion` `layout` prop — segmentos transicionam suavemente quando %s mudam.
- Contador flutuante: `Total: 100% ✓` (verde) ou `97% — ajuste` (vermelho, bloqueia salvar).
- Tooltip ao hover: "Travado em 10% — não rebalanceia".

---

## Etapa 3 — AutoPilotConfig Card Completo (Bloco B UI)

**Component `AutoPilotConfig.tsx`** substitui o switch atual em `/agenda/settings`:

1. Master switch + dia/hora geração.
2. Chips Seg–Dom toggle (active_days).
3. Posts/dia (1–6) + array horários dinâmico (valida `length === posts_per_day`, alerta vermelho se mismatch).
4. `<ContentMixSlider />` (Etapa 2).
5. Tema fio condutor (textarea opcional).
6. Toggle "Aprovação manual" com explicação.
7. **Detector conflitos**: query lê `instagram_posts` próxima semana → `⚠️ 2 posts manuais em Ter/Qui — Piloto pula esses slots.`
8. **Status do último run** (lê `autopilot_runs`):
   - `✓ Última geração: Dom 20:00 — 15 posts criados`
   - `⚠️ Falha em Dom 20:00: rate limit — [Tentar novamente]`
9. Resumo dinâmico + botão "Gerar agora" (loading: "A IA está orquestrando seus posts…").

---

## Etapa 4 — Edge Function `auto-pilot-generate` (Bloco C)

**Único batch JSON** (otimização Sempre Free — 15 posts em 1 chamada):

```text
1. INSERT autopilot_runs (status='running', triggered_by).
2. Lê auto_pilot_config + user_content_profile.
3. Calcula próxima semana no tz do user.
4. Lê últimos 10 posts → "evite repetir temas: [...]".
5. Lê posts manuais já agendados na semana → exclui slots (anti-overwrite).
6. Tool calling DSV (1 chamada, retorna array completo):
   System: "Você é Social Media Sr de finanças/recuperação de crédito em
            Joinville/SC. Voz: autoridade empática.
            REGRAS DE OURO INVIOLÁVEIS:
            - Pagamento SEMPRE antes do protocolo do nome
            - Nome PODE ser limpo ANTES da quitação total da dívida
            - Hashtags fixas: #CreditoJoinville #RecuperacaoDeCredito #DSVSolucoes
            - +3 hashtags dinâmicas por post"
   Tool: generate_weekly_batch → array<{day_offset, time_slot, content_category,
                                       title, caption, hashtags[]}>
7. Failover JSON: parse falhar → retry 1× safe prompt (3 posts simples).
8. Insere todos em instagram_posts (source='auto_pilot', content_category, metadata).
9. UPDATE autopilot_runs (status='success'|'partial', posts_generated, duration_ms).
10. Em qualquer exceção: UPDATE autopilot_runs status='failed', error_message.
```

**Cron**: `pg_cron` hourly → POST `/api/public/hooks/auto-pilot-tick` → itera configs `enabled=true` onde dia+hora batem no tz do user → invoca edge function.

**UI Notificação cron falho**: hook `useAutopilotHealth()` lê últimos 7 dias de `autopilot_runs`. Se último esperado falhou ou está atrasado >2h, mostra banner no topo de `/agenda/settings` e badge vermelho na aba: `⚠️ Última geração falhou — [Ver detalhes]`.

---

## Etapa 5 — Fila de Aprovação Avançada (Bloco D)

**Nova rota `/agenda/aprovacao`** + 4ª aba no header com badge `(N)` em realtime via Supabase channel.

**UI `ApprovalCard.tsx`**:
- Tag colorida da `content_category` (paleta dos sliders).
- Preview: hora, título, caption, hashtags.
- Ações: `[✓ Aprovar]` `[✏️ Editar]` `[↻ Regenerar ▾]` `[🗑]`.
- Optimistic update no aprovar (some sem reload).

**Seleção múltipla por categoria** (`BulkActionsBar.tsx`):
- Filtros chips no topo: `[Todas (12)] [📘 Educativo (5)] [💚 Engajamento (3)] [💜 Inspiracional (2)] [❤️ Venda (2)]`.
- Checkbox em cada card + `[Selecionar todos visíveis]`.
- Ações bulk: `[✓ Aprovar 5 selecionados]` `[↻ Regenerar 5]` `[🗑 Rejeitar 5]`.

**Regenerate com Antes/Depois** (`RegenerateMenu.tsx`):
- Submenu: "Mudar tom", "Mais curto", "Trocar categoria ▸", "Refazer do zero".
- Antes de chamar a IA: salva `caption` atual em `previous_caption`.
- Após retorno: abre **`CompareDialog.tsx`** com 2 colunas lado a lado:
  ```text
  ┌──────────────────┬──────────────────┐
  │ ANTES            │ DEPOIS           │
  │ caption original │ nova caption     │
  │ #hashtags        │ #hashtags        │
  ├──────────────────┴──────────────────┤
  │ [Manter original] [Aceitar nova]    │
  │ [Tentar outra variação]             │
  └─────────────────────────────────────┘
  ```
- Diff highlight (verde adicionado, vermelho removido) via lib `diff` (pequena, ~20KB).

---

## Etapa 6 — Templates Modelo DSV (Bloco E)

**Aba "Modelos de Exemplo"** em `/agenda/templates` — **6 templates estáticos** em `src/components/templates/dsvTemplateDefinitions.ts`:

| # | Categoria | Nome | Hook | Regra DSV |
|---|-----------|------|------|-----------|
| 1 | Educativo | Mito da Dívida Paga | "Limpe o nome ANTES de quitar" | Nome antes da quitação |
| 2 | Venda | Checkup Crédito Express | CTA WhatsApp/Direct | — |
| 3 | Engajamento | O que trava seu Score? | Enquete carrossel | — |
| 4 | Inspiracional | Vida Nova, Nome Limpo | Storytelling recomeço | — |
| 5 | Educativo | Manual do Protocolo | "Pagamento ANTES do protocolo" | Pagamento antes |
| 6 | Venda | Limpeza 24h/48h | Urgência | — |

**Card v2**: mockup mini Instagram, tag colorida categoria, contador "Usado N vezes" (lê `instagram_posts WHERE source='template' AND generation_metadata->>'template_id'=...`), botões `[Usar este modelo]` (clona p/ draft) e `[✨ Variar com IA]` (chama edge function que mantém estrutura, reescreve texto).

---

## Etapa 7 — Webhook Make.com Bidirecional (Bloco F)

**Saída** (já existe em `PostEditorPanel.tsx`): payload diferenciado por `source`:
```json
{
  "post_id": "...", "caption": "...",
  "image_url": "..." | null,
  "scheduled_at": "...", "source": "auto_pilot|manual|template",
  "needs_image": true
}
```

**Entrada** — nova route `src/routes/api/public/hooks/make-callback.ts`:
- POST recebe `{ post_id, status, instagram_url, error? }`.
- Verifica HMAC com `MAKE_WEBHOOK_SECRET` (vou pedir o secret quando implementar).
- Atualiza `instagram_posts.external_post_url` + `status='posted'` + `posted_at`.
- Insere `post_events` row.

UI: `PostCard.tsx` ganha botão `[Ver no Instagram ↗]` quando `external_post_url` existe.

---

## Arquivos

```text
NOVOS:
+ supabase/migrations/<ts>_autopilot_v2.sql
+ supabase/functions/analyze-site/index.ts
+ supabase/functions/analyze-logo/index.ts
+ supabase/functions/auto-pilot-generate/index.ts
+ supabase/functions/regenerate-post/index.ts
+ src/routes/api/public/hooks/auto-pilot-tick.ts
+ src/routes/api/public/hooks/make-callback.ts
+ src/routes/agenda.aprovacao.tsx
+ src/components/agenda/AutoPilotConfig.tsx
+ src/components/agenda/ContentMixSlider.tsx
+ src/components/agenda/SiteImportDialog.tsx
+ src/components/agenda/LogoUploadFallback.tsx
+ src/components/agenda/ApprovalCard.tsx
+ src/components/agenda/BulkActionsBar.tsx
+ src/components/agenda/RegenerateMenu.tsx
+ src/components/agenda/CompareDialog.tsx
+ src/components/agenda/AutopilotHealthBanner.tsx
+ src/components/agenda/BrandPaletteBadge.tsx
+ src/components/templates/dsvTemplateDefinitions.ts
+ src/hooks/use-autopilot-health.tsx

ALTERADOS:
~ src/routes/agenda.settings.tsx     (substitui card Piloto + import URL + health banner)
~ src/routes/agenda.templates.tsx    (aba "Modelos DSV")
~ src/routes/agenda.tsx              (4ª aba "Aprovação (N)" badge realtime)
~ src/components/agenda/PostCard.tsx (botão "Ver no Instagram" se external_post_url)
~ src/lib/agenda-api.ts              (hooks: useAutoPilotConfig, useUpdateAutoPilot,
                                      usePendingApproval, useApprovePost, useBulkApprove,
                                      useAnalyzeSite, useAnalyzeLogo, useGenerateNow,
                                      useRegenerate, useAutopilotRuns)
~ supabase/config.toml               (verify_jwt p/ novas funções)
```

---

## Limites honestos

- **pg_cron**: precisa estar habilitado. Fallback `lazy_check_autopilot` no mount do `__root.tsx` se não disponível.
- **Mídia auto_pilot**: nasce SEM imagem. Você anexa na fila. Geração de imagem por IA fora do escopo.
- **Paleta scrapeada**: extrai de CSS inline + theme-color. SPAs sem SSR retornam vazio → fallback upload logo.
- **Locks slider**: máximo 3 (1 livre mínimo p/ rebalancear). UI bloqueia tentativa do 4º.
- **Diff Antes/Depois**: lib `diff` adiciona ~20KB. Aceitável.
- **Make HMAC**: precisa configurar `MAKE_WEBHOOK_SECRET` no Make.com cenário (vou guiar).
- **Conflito horário**: detectado client-side. Geração concorrente não coberta.
- **Batch 15 posts**: gemini-3-flash suporta. Se passar contexto, fallback para 2 batches de 7-8.

---

## Ordem de execução

1. **Migration** schema completo + autopilot_runs.
2. **`analyze-site` + `analyze-logo`** + `SiteImportDialog` + `LogoUploadFallback`.
3. **`ContentMixSlider`** magnético com locks + barra animada.
4. **`AutoPilotConfig`** card + hooks + `AutopilotHealthBanner`.
5. **`auto-pilot-generate`** edge function + log + cron + tick route.
6. **`/agenda/aprovacao`** + ApprovalCard + BulkActionsBar + RegenerateMenu + CompareDialog.
7. **6 templates DSV** + aba modelos + `regenerate-post` (Variar com IA).
8. **Make callback** + botão "Ver no Instagram".

