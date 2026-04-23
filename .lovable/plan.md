# Trend Scraper AI v2 — Pipeline 3 estágios + Fallbacks + Cache + Confiança

Plano original aprovado, agora com os 6 incrementos (pipeline em 3 chamadas, fallback de scraping, score de confiança, UX incremental, cache por URL, template engine real) + arquitetura de 60s em fases.

## Visão geral do fluxo

```text
Cole URL → [Raspar Agora] → 60s budget total
 ┌─────────────────────────────────────────────────────────┐
 │ 0-2s   Cache hit? (trend_items por url_hash)           │
 │ 2-7s   Stage A: fetch HTML (5s timeout)                │
 │ 7-15s  Limpeza + extração local (h1, meta, OG, JSON-LD)│
 │ 15-18s Decide: conteúdo OK | Fallback OG | Fallback IA │
 │ 18-32s IA-1 EXTRAÇÃO  → 10 infos + confianca_extracao  │
 │ 32-45s IA-2 ANÁLISE   → keywords, ângulo, viral, ideias│
 │ 45-58s IA-3 GERAÇÃO   → 5 títulos + rascunho final     │
 │ 58-60s Buffer / salvar trend_items / responder         │
 └─────────────────────────────────────────────────────────┘
```

UX recebe **3 eventos via SSE** (`stage:extracted`, `stage:analyzed`, `stage:generated`) — cada um pinta uma parte da tela. Sensação: IA trabalhando ao vivo.

## UI final (1228×796 — exatamente o seu print, com os incrementos)

```text
┌────────────────────────────────────────────────────────────────┐
│ [🔥 Raspar URL]  [📡 Vitrine Make.com]                          │
├────────────────────────────────┬───────────────────────────────┤
│ 1. Configurar Raspagem         │ 3. Escolher Template (5)      │
│ [URL_____________] [Raspar▶]   │ Educar Inspirar Entreter      │
│ Idioma:[auto▾] Qtd:[10▾]       │ Convencer Anunciar            │
│ ▰▰▰▰▰▰▱▱▱▱ 60% Analisando…     │ (clique = só re-roda IA-3)    │
│ 🟢 Confiança: Alta (87/100)    │                               │
├────────────────────────────────┼───────────────────────────────┤
│ 2. Informações Capturadas      │ 4. Rascunho Gerado pela IA    │
│ 1. Título      [✏️] [Título]   │ Título sugerido (editável):   │
│ 2. Resumo      [✏️] [Resumo]   │ {h1 reescrito}                │
│ 3. Keyword           [Keyword] │ 5 variações: [viral][autorid] │
│ … 10 itens, todos editáveis    │ [alerta][oportun][direto]     │
│ Palavras-chave SEO: chips ✏️   │ Rascunho: …                   │
│                                │ [Regenerar][Copiar][Salvar]   │
└────────────────────────────────┴───────────────────────────────┘
 ⓘ 1.Cole URL ▸ 2.Raspar ▸ 3.Revisar ▸ 4.Template ▸ 5.Salvar
```

Estados visuais do progresso:

- **0–30%** "🔎 Buscando conteúdo da página…"
- **30–70%** "🧠 Analisando informações relevantes…"
- **70–100%** "✍️ Gerando rascunho estratégico…"
- **>8s sem mudar de etapa**: "Conteúdo mais complexo — aprofundando a análise para melhorar a qualidade" (texto secundário, sem assustar)

Score de confiança aparece como badge colorido **assim que o stage A termina**: 🟢 Alta (≥75) / 🟡 Média (40-74) / 🔴 Baixa (<40).

## Backend: Edge function `scrape-trend` (3 estágios + SSE)

Arquivo: `supabase/functions/scrape-trend/index.ts`

Responde `**text/event-stream**` com 4 eventos:

```text
event: stage:fetched     data: { confianca, fonte_extracao, raw }
event: stage:extracted   data: { titulo, resumo, …10 infos }
event: stage:analyzed    data: { keywords, angulo, nivel_viral, ideias_de_conteudo, emocao_predominante }
event: stage:generated   data: { titulos_gerados[5], template_escolhido, rascunho_post }
event: done              data: { trend_id, total_ms }
```

### Pipeline (orçamento de 60s, com timeouts por fase)

```text
TIMEOUT_TOTAL = 60_000
FETCH_TIMEOUT = 5_000   IA_EXTRACT = 14_000
PROCESS_LIMIT = 8_000   IA_ANALYZE = 12_000
                        IA_GENERATE = 13_000
BUFFER = 8_000
```

**Fase 0 — Cache (sempre primeiro)**  
Calcula `url_hash` (mesma função do `trend-capture.ts` já existente). Faz `select` em `trend_items` por `(user_id, url_hash)` com `created_at > now() - 7d`. Se existe e tem `generation_metadata` (vou usar esse campo do `instagram_posts` adaptado, ver "Persistência" abaixo), **retorna o cache em 1 evento `done` com `from_cache:true**` — UX mostra "♻️ Reutilizando análise recente". Você pode forçar bypass clicando "Forçar nova análise".

**Fase 1 — Scraping com fallback em cascata**

```ts
// Fallback 1: fetch direto
try {
  html = await fetchWithTimeout(url, 5_000)
  cleaned = stripHtml(html)  // remove scripts/styles/nav/footer/ads
  extracted = parseLocal(cleaned) // <title>, OG, JSON-LD Article, h1/h2/p
  confianca = scoreLocal(extracted) // 0-100 baseado em quantos campos vieram
} catch { confianca = 0 }

// Fallback 2: só OG tags se conteúdo principal falhou
if (confianca < 30 && html) {
  extracted = parseOgOnly(html)
  fonte_extracao = "og_meta"
  confianca = Math.max(confianca, 40)
}

// Fallback 3: IA cega (URL + título da página apenas)
if (confianca < 20) {
  extracted = await aiExtractFromUrl(url)
  fonte_extracao = "ia_blind"
  confianca = 35  // IA cega nunca passa de Médio-baixo
}
```

Emite `stage:fetched` com `confianca` e `fonte_extracao` (`html_full | og_meta | ia_blind | cache`). UI já pinta o badge.

**Fase 2 — IA-1 EXTRAÇÃO** (`google/gemini-3-flash-preview`, tool calling)  
Tool `extract_trend_info` → 10 campos:

```json
{
  "titulo": "", "resumo": "", "tema": "", "categoria": "",
  "data_publicacao": "", "fonte": "", "url": "",
  "entidades": [], "estatisticas": [], "destaque": "",
  "confianca_extracao": 0
}
```

A IA recalibra `confianca_extracao` (média ponderada da `confianca` local + qualidade percebida do conteúdo). Emite `stage:extracted`.

**Fase 3 — IA-2 ANÁLISE ESTRATÉGICA** (mesmo modelo, tool calling)  
Tool `analyze_trend` → recebe os 10 campos + retorna:

```json
{
  "palavras_chave": [...8],
  "angulo": "polêmico|educativo|alerta|oportunidade",
  "nivel_viral": "baixo|médio|alto",
  "publico_ideal": "",
  "insight": "",
  "emocao_predominante": "medo|desejo|urgência|curiosidade",
  "ideias_de_conteudo": ["Reels…", "Carrossel…", "Story…"]
}
```

Emite `stage:analyzed`.

**Fase 4 — IA-3 GERAÇÃO** (mesmo modelo, tool calling)  
Tool `generate_drafts` → recebe extração + análise + `template_escolhido`. **Template engine real** (não muda só tom — muda **estrutura** do prompt):


| Template      | Estrutura do prompt enviado à IA-3                                              |
| ------------- | ------------------------------------------------------------------------------- |
| **educar**    | Hook curiosidade → contexto → 3 pontos numerados → mini-conclusão → CTA "salve" |
| **inspirar**  | Quebra de padrão emocional → história/analogia → insight → CTA "marque alguém"  |
| **entreter**  | Joke/observação → 2 ironias → punchline → CTA "comenta aí"                      |
| **convencer** | Dor amplificada → agitação → solução → prova → CTA forte "começa hoje"          |
| **anunciar**  | Headline notícia → o que mudou → impacto → próximo passo → CTA "leia/clique"    |


Devolve `titulos_gerados[5]` (1 por estilo: viral/autoridade/alerta/oportunidade/direto) + `rascunho_post` (800-1500 chars + hashtags). Emite `stage:generated`.

**Fase 5 — Persistência + cache**  

- `upsert` em `trend_items` (user_id + url_hash) com todos os campos do schema atual + `generation_metadata` em `instagram_posts` ao salvar como rascunho. **Não preciso de migration** — `trend_items` já guarda título/resumo/keywords/source_url/etc.; o JSON completo da análise vai num campo extra que adiciono (ver migration mínima abaixo).
- Emite `event: done` com `trend_id`.

**Guardrails de tempo**:

- Se em 25s ainda estiver na Fase 2 (IA-1), pula análise extra e vai direto pra Fase 4 com prompt simplificado.
- Em 50s força fechamento e devolve o que tiver com `partial:true`.
- Erros 429/402 do gateway viram eventos `event: error` com mensagens claras na UI.

### Migration mínima (1 coluna)

```sql
ALTER TABLE public.trend_items
  ADD COLUMN IF NOT EXISTS analysis_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS confianca_extracao smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS fonte_extracao text NOT NULL DEFAULT 'html_full';

-- Política de INSERT própria (hoje só Make.com insere via service role)
CREATE POLICY "Users insert own trend items"
  ON public.trend_items FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
```

`analysis_payload` guarda o JSON completo (5 títulos, ideias, insight, ângulo, emoção…) — assim cache reutiliza tudo sem re-chamar IA.

## Frontend

### Hook novo `useScrapeTrend` em `src/lib/agenda-api.ts`

Não usa `useMutation` padrão — usa **fetch + ReadableStream** para consumir SSE igual ao exemplo do AI Gateway. Estado interno:

```ts
{
  stage: "idle" | "fetching" | "extracting" | "analyzing" | "generating" | "done" | "error",
  progress: 0-100,
  fromCache: boolean,
  confianca: number,
  fonteExtracao: "html_full"|"og_meta"|"ia_blind"|"cache",
  extracted: {…10 campos} | null,
  analysis: {…} | null,
  draft: { titulos_gerados, template_escolhido, rascunho_post } | null,
  error: string | null,
}
```

Cada evento SSE atualiza só sua fatia → React re-renderiza incrementalmente. Aceita `AbortController` para cancelar.

### `TrendScraper.tsx` (componente principal, ~450 linhas)

Grid 2×2 com `lg:grid-cols-2`, empilha mobile. Usa o estado do hook para:

- **Card 1**: input URL + botão Raspar/Cancelar + selects + barra de progresso animada (3 fases) + badge de confiança colorido (aparece após `stage:fetched`) + alerta se `fromCache` com botão "Forçar nova análise".
- **Card 2**: lista numerada das 10 infos. **Cada item editável inline** (clica no ✏️ → vira `<input>` → blur salva no estado local). Chips de keywords editáveis (clica chip = remove, input no fim = adiciona). Campos com skeleton até `stage:extracted` chegar.
- **Card 3**: 5 botões de template. Clique em template **diferente** depois de `stage:generated` → dispara endpoint leve `regenerate-draft` que só roda IA-3 com novo template (3-5s, não refaz scraping).
- **Card 4**: título sugerido grande + 5 variações como tabs/chips clicáveis (selecionar uma vira o título principal) + corpo do rascunho em textarea editável + 3 botões: `Regenerar` (só IA-3), `Copiar` (clipboard), `Salvar Rascunho` (cria post + persiste `analysis_payload` em `trend_items`).
- **Footer**: 5 passos numerados (estilo do print).

Empty state: ilustração + "Cole uma URL acima para começar" + sugestões de URLs colaveis (3 exemplos clicáveis: noticia.com, blog.tld, …).

Erro: alerta vermelho no Card 1 com mensagem específica:

- 401/403 do site → "Esse site bloqueia scraping. Tentamos via OG tags."
- timeout → "Site demorou demais. Tente novamente."
- 402 IA → "Créditos de IA esgotados — adicione créditos no Workspace."
- 429 IA → "Muitas requisições. Aguarde alguns segundos."

### Endpoint auxiliar `regenerate-draft`

`supabase/functions/regenerate-draft/index.ts` — recebe `{ trend_id, template, edits? }`, lê `analysis_payload` do cache, roda só IA-3 com o novo template + edições do usuário (título/keywords editados), devolve novo rascunho em ~5s. Sem SSE (curto demais para valer a pena).

## Reorganização da rota

`src/routes/agenda.trends.tsx` ganha 2 abas no topo:

- **🔥 Raspar URL** (default) → `<TrendScraper />`
- **📡 Vitrine Make.com** → `<TrendHub />` (intacto, todo investimento preservado)

## O que NÃO vai entrar (e por quê)

- ❌ **Playwright/Puppeteer/Cheerio nativos** — quebram no Worker. Parsing local feito com regex + DOMParser polyfill leve (já incluído no runtime).
- ❌ **Redis/BullMQ/fila externa** — uma URL é uma chamada de 60s, síncrona via SSE resolve. Cache é no próprio Postgres.
- ❌ **Tabela nova `drafts**` — `instagram_posts` já é a tabela de rascunhos do projeto inteiro.
- ❌ **A/B testing de títulos / auto-aprendizado** — fora de escopo desta entrega; fica como gancho futuro (os 5 títulos já ficam guardados em `analysis_payload`, dá pra construir depois).
- ❌ **Streaming token-a-token do rascunho** — SSE por estágio (3 eventos) já entrega 90% da percepção de "IA ao vivo" sem complexidade extra de parsing de tokens parciais.

## Arquivos tocados

- ➕ `supabase/functions/scrape-trend/index.ts` (~350 linhas, pipeline 3 estágios + SSE + fallbacks)
- ➕ `supabase/functions/regenerate-draft/index.ts` (~120 linhas, só IA-3)
- ➕ `supabase/migrations/<ts>_trend_scraper.sql` (3 colunas + 1 política)
- ➕ `src/components/agenda/TrendScraper.tsx` (~450 linhas)
- ➕ `src/components/agenda/TrendScraperProgress.tsx` (~80 linhas, barra de progresso 3-fases)
- ➕ `src/components/agenda/ConfidenceBadge.tsx` (~40 linhas)
- ✏️ `src/lib/agenda-api.ts` (+ `useScrapeTrend` SSE, `useRegenerateDraft`, `useSaveTrendDraft`)
- ✏️ `src/routes/agenda.trends.tsx` (Tabs Raspar URL / Vitrine Make.com)

# 4. 💡 Se você REALMENTE quiser verificar no Instagram

(use só como backup)

## ✔ abordagem menos ruim:

- usar URL do post
- verificar se retorna status 200
- buscar OG meta

Mas:

👉 ainda instável

&nbsp;

# 7. ⚠️ Se você insistir em scraping

Então faça assim:

- use proxy rotativo
- delay aleatório
- user-agent real
- cache agressivo

Mesmo assim:  
👉 não confiável