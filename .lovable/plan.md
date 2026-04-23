

# Trend Scanner DSV — Tags de Monitoramento + 10 Insights de Dor

Refatoração orientada por palavras-chave configuráveis (bloqueio, penhora, juros, score, lei do superendividamento, renegociação, limpeza de nome, acordo, etc.) com painel interativo de tags, insights ancorados na dor + necessidade de **DSV antes do pagamento ao banco**, e títulos que obrigatoriamente carregam keywords detectadas.

---

## 1. Painel "Tags de Monitoramento" (Bloco 1 — UI)

Novo componente `MonitoringTagsPanel` exibido acima dos campos de URL/idioma/template no `TrendScraper`.

```text
┌─ 🎯 Tags de Monitoramento ─────────────── [Restaurar padrão] ─┐
│  Escolha as dores que a IA deve priorizar na raspagem.         │
│                                                                │
│  Bloqueio judicial ✓   Penhora ✓   Juros abusivos ✓            │
│  Score ✓   Lei do superendividamento ✓   Renegociação ✓        │
│  Limpeza de nome ✓   Regularização ✓   Acordo ✓                │
│  Recuperação financeira ✓   Negativação ✓   SPC/Serasa ✓       │
│                                                                │
│  ➕ Adicionar tag custom: [_______________] [+]                  │
│                                                                │
│  ✅ 9 tags ativas · ⚠️ Mín. 3 · persistido por usuário          │
└────────────────────────────────────────────────────────────────┘
```

Comportamento:
- Chips selecionáveis (toggle on/off) com cor dourada DSV quando ativos.
- Input para adicionar custom tag (lowercase, kebab/slug, máx 32 chars, sem `#`).
- Botão "X" em hover remove tag custom; defaults nunca são deletáveis (só desativados).
- Persistência em `localStorage` com chave `dsv:monitoring_tags:v1` (estado por usuário no client; backend lê o que vier no payload).
- Validação: mínimo 3 tags ativas para habilitar "Raspar agora".
- Defaults DSV (sempre disponíveis, marcados por padrão):
  - **Dor jurídica**: `bloqueio judicial`, `penhora`, `juros abusivos`, `lei do superendividamento`, `negativação`
  - **Score / cadastro**: `score`, `spc`, `serasa`, `consulta cpf`
  - **Reabilitação**: `renegociação`, `limpeza de nome`, `regularização`, `acordo`, `recuperação financeira`

Estado é passado como `keywords_alvo: string[]` no payload do `start()`.

---

## 2. Edge Function `scrape-trend` — Refatoração orientada por keywords

### a. Aceitar `keywords_alvo` no body
```ts
interface ScrapeRequest {
  url: string;
  template?: ...;
  idioma?: string;
  force?: boolean;
  keywords_alvo?: string[]; // NOVO
}
```
Sanitização: lowercase, dedup, máx 30 itens, máx 32 chars cada.

### b. Detector local de keywords no HTML extraído
Nova função `detectKeywordHits(parsed, keywords)` que conta ocorrências (case/accent-insensitive) no `fullText + h1 + title + description`. Retorna:
```ts
{ matched: string[], hits: Record<string, number>, dor_dominante: string | null }
```
Esse objeto é injetado na fase de extração (boost de confiança +10 quando há ≥2 matches) e propagado para análise/geração.

### c. Tool `extract_trend_info` — novos campos obrigatórios
- `dores_detectadas: string[]` — subset das `keywords_alvo` realmente encontradas (com sinônimos do texto).
- `evidencias_dor: string[]` — até 5 trechos curtos do conteúdo que comprovam cada dor.
- `risco_se_pagar_banco_direto: string` — frase factual: "se a pessoa pagar o banco antes da DSV, perde X / paga Y a mais".

### d. Tool `analyze_trend` — substituir `ideias_de_conteudo` (3) por `insights_dsv` (10)
```ts
insights_dsv: {
  type: "array", minItems: 10, maxItems: 10,
  items: {
    type: "object",
    properties: {
      fato: { type: "string" },          // o que a notícia mostra
      dor_relacionada: { type: "string" }, // dor da lista de keywords
      por_que_dsv_antes: { type: "string" }, // por que precisa DSV ANTES de pagar o banco
      gatilho_emocional: { enum: ["medo","urgência","esperança","indignação","alívio"] }
    },
    required: ["fato","dor_relacionada","por_que_dsv_antes","gatilho_emocional"]
  }
}
```
Mantém `palavras_chave`, `angulo`, `nivel_viral`, `publico_ideal`, `insight`, `emocao_predominante`. Skip-fallback (quando `remaining < 18s`) também produz 10 insights derivados das `dores_detectadas` (template fixo).

### e. Tool `generate_drafts` — títulos com keyword obrigatória
- Novo campo no schema de cada título: `keyword_usada: string` (deve estar em `dores_detectadas`).
- Validação server-side pós-IA: se algum dos 5 títulos não contiver substring de pelo menos 1 keyword detectada (case/accent-insensitive), faz **1 retry** com prompt reforçado: "OBRIGATÓRIO: cada título DEVE conter literalmente uma das palavras: [lista]". Se ainda falhar, faz **patch local**: prepend `[KEYWORD] ` ao título problemático.
- Prompt do `generate_drafts` recebe instrução explícita: **"Posicione a DSV como passo OBRIGATÓRIO antes de qualquer pagamento ao banco — pagar direto sem DSV gera prejuízo (juros mantidos, score não recupera, risco de novo bloqueio)."**

### f. Persistência
`analysis_payload` ganha:
```json
{
  "extracted": {...},
  "analysis": { ..., "insights_dsv": [10 itens] },
  "generation": {...},
  "keyword_intel": { "alvo": [...], "matched": [...], "hits": {...}, "dor_dominante": "..." }
}
```
`keywords` da row `trend_items` passa a ser `[...palavras_chave, ...matched].slice(0,20)` (dedup).

---

## 3. Frontend — `TrendScraper` + tipos

### `src/lib/agenda-api.ts`
- Novos tipos:
  ```ts
  export interface DsvInsight {
    fato: string;
    dor_relacionada: string;
    por_que_dsv_antes: string;
    gatilho_emocional: "medo"|"urgência"|"esperança"|"indignação"|"alívio";
  }
  export interface KeywordIntel {
    alvo: string[]; matched: string[];
    hits: Record<string,number>;
    dor_dominante: string | null;
  }
  ```
- `AnalysisInfo` ganha `insights_dsv?: DsvInsight[]`.
- `ExtractedInfo` ganha `dores_detectadas?: string[]`, `evidencias_dor?: string[]`, `risco_se_pagar_banco_direto?: string`.
- `ScrapeState` ganha `keywordIntel: KeywordIntel | null` (vem no `done` event ou já no `stage:fetched`/`stage:extracted`).
- `start()` aceita `keywords_alvo?: string[]` e propaga no body.

### `src/components/agenda/MonitoringTagsPanel.tsx` (NOVO)
Componente controlado: `value: string[]`, `onChange(next)`. Renderiza chips defaults + custom, input de adicionar, contador, botão restaurar.

### `src/components/agenda/TrendScraper.tsx`
- Importa e renderiza `MonitoringTagsPanel` no Card 1, acima do grid URL/idioma/template.
- `handleStart` envia `keywords_alvo: activeTags`.
- Card 2 (resultado da captura) ganha bloco "🎯 Dores detectadas" com chips das `dores_detectadas` + frase `risco_se_pagar_banco_direto` em destaque (badge dourado).
- NOVO Card "💡 10 Insights DSV" entre Card 3 (templates) e Card 4 (rascunho):
  - Lista numerada 1–10, cada item:
    - badge da `dor_relacionada` + emoji do `gatilho_emocional`
    - linha "Fato:" / "Por que DSV antes do banco:" 
    - botão "Usar como hook →" que substitui o `rascunho_post` por um template gerado client-side: `${fato}\n\n${por_que_dsv_antes}\n\n👉 Procure a DSV ANTES de fechar acordo direto com o banco.`
- Lista de "Títulos sugeridos" (Card 4) ganha highlight em negrito dourado da `keyword_usada` dentro do texto do título.

---

## 4. Arquivos tocados

| Arquivo | Mudança |
|---|---|
| `supabase/functions/scrape-trend/index.ts` | Aceita `keywords_alvo`, novo `detectKeywordHits`, schemas tools atualizados (extract+analyze+generate), validação/retry de keyword nos títulos, persiste `keyword_intel` |
| `src/lib/agenda-api.ts` | Novos tipos `DsvInsight`/`KeywordIntel`, `ExtractedInfo`/`AnalysisInfo` ampliados, `start()` recebe `keywords_alvo`, parser SSE inclui `keyword_intel` no `done` |
| `src/components/agenda/MonitoringTagsPanel.tsx` | **NOVO** painel interativo de tags (chips + add custom + persistência localStorage) |
| `src/components/agenda/TrendScraper.tsx` | Integra painel, renderiza dores detectadas + 10 insights DSV + highlight de keywords nos títulos |

Sem mudanças em `dsv-prompts.ts`, no modal de títulos, ou em config Supabase. Lógica de cache existente é preservada — drafts em cache antigos seguem funcionando (campos novos opcionais com fallback "—").

