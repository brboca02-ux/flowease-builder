

# Plano consolidado: Geração dual (texto + imagem) + Neuromarketing + UX de elite

## Visão geral

O `generate-post-ai` vira um motor completo: texto persuasivo (Open Loops, Nudge), imagem 1:1/9:16 com Nano Banana, roteiro HeyGen com gatilhos de retenção, validação DSV, cache, auto-limpeza, e UX com transição suave entre formatos. Tudo dentro do Lovable AI Gateway — **zero API keys novas, sempre free**.

---

## 1. Edge function `generate-post-ai` — reescrita

**Resposta sempre JSON** (nunca HTML), com este shape:

```json
{
  "ok": true,
  "caption": "...",
  "hashtags": ["#a"],
  "open_loop": "...",            // hook 1.5s
  "retention_hook": "...",       // gancho final
  "next_post_suggestion": "...", // próxima jornada
  "avatar_script": "...",        // só reels, com [pausa]/[ênfase]
  "screen_captions": ["..."],    // só reels
  "viral_score": 78,             // 0-100
  "dsv_compliance": {
    "ok": true,
    "warnings": ["..."]          // ex: "Não menciona pagamento antes do protocolo"
  },
  "image": {
    "ok": true,
    "storage_path": "post-media/<uid>/<uuid>.png",
    "mime": "image/png",
    "format": "1:1" | "9:16"
  } | { "ok": false, "error": "...", "retry_token": "..." }
}
```

**Fluxo interno:**

1. **Texto** com `google/gemini-2.5-flash` — prompt do sistema reforçado:
   - Regra inegociável: pagamento antes do protocolo, nome pode ser limpo antes da quitação
   - Open Loops nos primeiros 1.5s do roteiro
   - Nudge + Copywriting persuasivo
   - Narrativa de "conquista da liberdade financeira"
   - Gancho de retenção no final
2. **Imagem** com `google/gemini-2.5-flash-image` em paralelo (`Promise.allSettled`):
   - Aspecto pedido via prompt: `1:1` (feed) ou `9:16` (reels/story)
   - Estilo "luxo profissional DSV"
3. **Timeout inteligente de 15s na imagem**: se demorar, retorna texto imediatamente com `image.ok=false` + `retry_token`. Cliente pode chamar `?retry=<token>` para tentar de novo em background.
4. **Validação DSV**: regex/keyword check sobre a caption — se for sobre crédito/limpeza e omitir "pagamento antes do protocolo", retorna warning.
5. **Viral score**: heurística simples (hook < 60 chars, CTA presente, hashtags 5-10, emojis, números) — entre 0 e 100.
6. **Cache hit**: SHA-256 de `(topic+postType+niche)` consultado em `ai_media_cache`. Hit → retorna `storage_path` cacheado, pula geração de imagem.
7. **Upload para Storage**: decodifica base64 → `post-media/<userId>/<uuid>.png` usando client autenticado.
8. **Toda exceção** → `{ ok: false, error: "msg legível" }` com `Content-Type: application/json`.

---

## 2. Migration: cache + auto-limpeza

```sql
CREATE TABLE public.ai_media_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  cache_key text NOT NULL,
  storage_path text NOT NULL,
  mime text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, cache_key)
);
ALTER TABLE public.ai_media_cache ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.ai_media_cache FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "own insert" ON public.ai_media_cache FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own delete" ON public.ai_media_cache FOR DELETE USING (auth.uid() = user_id);
```

**Auto-limpeza** via novo cron `/api/public/hooks/storage-cleanup` (pg_cron diário às 3h):
- Deleta arquivos do bucket `post-media` cujo post associado foi `posted` há > 30 dias.
- Deleta linhas de `ai_media_cache` órfãs (storage_path não existe mais).
- Loga em `autopilot_runs` com `triggered_by='storage-cleanup'`.

---

## 3. Frontend: `PostDetailPanel` + `PostEditorPanel`

### Estado de geração
```ts
type GenState = "idle" | "thinking" | "writing" | "imaging" | "done" | "error";
const [progress, setProgress] = useState(0);
const [elapsed, setElapsed] = useState(0); // cronômetro vivo
```

Etapas com `<Progress />`:
- 10% "Pensando no roteiro..."
- 40% "Escrevendo legenda..."
- 70% "Criando imagem..."
- 100% "Pronto"

Botão mostra: `<Sparkles> Gerando... (2.3s)`.

### Seletor visual Feed/Reels/Story
Substitui texto por **ícones grandes** (lucide):
- Feed → `<Frame />` + label
- Reels → `<Clapperboard />` + label
- Story → `<Smartphone />` + label

Estado ativo: borda primária + glow sutil.

### Mockup adaptativo com transição suave
O `<InstagramPreview>` envolve em motion div:
```tsx
<div
  className="transition-all duration-500 ease-out"
  style={{ aspectRatio: postType === "feed" ? "1/1" : "9/16" }}
>
```
Mudança de tab → o mockup do iPhone "estica" suavemente.

### Campos HeyGen (apenas Reels)
Após geração, três cards aparecem:
- 🎬 **Roteiro do Avatar** — textarea readonly + botão Copy
- 💬 **Legendas de Tela** — lista, cada item com botão Copy
- 🪝 **Gancho de Retenção** — input readonly + botão Copy

**Feedback do Copy**: ícone `<Copy />` vira `<Check className="text-green-500" />` por 2s após clique.

### Card "Análise de Engajamento" (Viral Score)
Após geração, card com:
- Número grande (ex: 78) com gradient verde→roxo conforme valor
- Label "Potencial Viral"
- Barra de progresso animada subindo do 0 ao valor final (dopamina visual)

### Card de avisos DSV
Se `dsv_compliance.warnings.length > 0`:
```
⚠️ Atenção DSV
• Não menciona pagamento antes do protocolo
[Reforçar legenda]  [Ignorar]
```
Botão "Reforçar" reenvia à IA pedindo correção.

### Próximo Post (Jornada Sequencial)
Card no final:
```
🔗 Continue a jornada amanhã
"Ontem vimos como limpar; amanhã vou te mostrar o erro que faz 90%..."
[Agendar este]
```
Salva como rascunho com flag `generation_metadata.parent_post_id` referenciando o atual.

### Botão "Tentar gerar imagem novamente"
Aparece se `image.ok === false`. Reusa `retry_token` para não cobrar segundo crédito de texto.

### Validação pré-envio (check-list invisível)
No botão "Publicar agora" / "Agendar":
- Se `postType === "reels"` && (sem `media_url` que seja vídeo OU sem `avatar_script`) → botão desabilitado com tooltip: "Falta o conteúdo visual para este Reels".
- Se `postType === "feed"` && sem `media_url` → tooltip: "Adicione uma imagem".

### Blindagem total
Wrapper em torno de `supabase.functions.invoke`:
```ts
function safeParseAIResponse(data: unknown): AIResponse {
  if (typeof data !== "object" || data === null) {
    throw new Error("Resposta inválida do servidor");
  }
  if (typeof (data as any).caption !== "string" && !(data as any).error) {
    throw new Error("Formato de resposta inesperado");
  }
  return data as AIResponse;
}
```
Mensagens de erro **nunca** renderizadas se contiverem `<` ou `>` — sanitizadas antes do toast.

---

## 4. Banner de saúde — 3 estados

`BufferConnectionBanner` evolui:
- 🟢 **Verde** (atual): conectado + ≥1 post agendado nas próximas 24h
- 🟡 **Amarelo novo**: conectado mas 0 posts amanhã → "⚠️ Interrupção iminente: sem conteúdo programado. [Gerar agora]"
- 🔴 **Vermelho** (atual amarelo): desconectado

Botão "Gerar agora" → `useGenerateNow()`.

---

## 5. Linha visual de Jornadas Sequenciais

No `MonthGrid` e `DayTimeline`, posts ligados (`generation_metadata.parent_post_id`) ganham:
- Ícone 🔗 no canto superior
- Borda esquerda violeta sutil
- Tooltip: "Parte da jornada: <título do parent>"

---

## 6. Configurações: Modo Econômico

Novo card em `/agenda/settings`:
```
💰 Modo econômico
☐ Gerar apenas texto por padrão (economiza créditos)
☐ Pular cache de imagem
```
Persistido em `auto_pilot_config` (novas colunas booleanas).

---

## 7. Tendências: salvar para depois

Em `/agenda/trends` (já existe a rota — vou só adicionar): cada card de notícia ganha:
- Botão "Gerar agora" (já)
- Botão **"Salvar para depois"** → cria post `draft` com `generation_metadata.from_trend = true`
- Selo **"🔥 Potencial de Hype"** se score > 70

---

## 8. Teste E2E (Vitest)

`src/components/agenda/__tests__/generate-post-ai.test.ts` — 4 cenários:

1. **Sucesso completo** → caption + hashtags + image.ok=true, nenhum HTML no DOM.
2. **Imagem timeout** → caption setada, botão "Tentar novamente" visível.
3. **Resposta corrompida (string HTML)** → toast amigável, sem renderização de tags.
4. **Aviso DSV** → card de warning aparece quando keyword "limpeza" sem "pagamento antes" detectada.

Cada teste: `render(<PostDetailPanel ... />)`, mock `supabase.functions.invoke`, click no botão Gerar, asserts.

---

## 9. Arquivos afetados

| Arquivo | Mudança |
|---|---|
| `supabase/functions/generate-post-ai/index.ts` | Reescrita: dual gen, timeout, cache, DSV, viral score, neuromarketing |
| `supabase/migrations/<ts>_ai_media_cache.sql` | Nova tabela + RLS |
| `supabase/migrations/<ts>_econ_mode.sql` | Colunas em `auto_pilot_config` |
| `src/routes/api/public/hooks/storage-cleanup.ts` | Novo cron de limpeza |
| `src/components/agenda/PostDetailPanel.tsx` | Progress, ícones, mockup adaptativo, HeyGen cards, viral score, validação |
| `src/components/agenda/PostEditorPanel.tsx` | Espelha mudanças relevantes |
| `src/components/agenda/BufferConnectionBanner.tsx` | 3º estado amarelo + CTA |
| `src/components/agenda/MonthGrid.tsx` + `DayTimeline.tsx` | Indicador de jornada (link 🔗) |
| `src/routes/agenda.settings.tsx` | Card "Modo econômico" |
| `src/routes/agenda.trends.tsx` (se existir) ou criar | Botão "Salvar para depois" + selo Hype |
| `src/lib/agenda-api.ts` | Helper `generatePostAI()` + `safeParseAIResponse()` |
| `src/components/agenda/__tests__/generate-post-ai.test.ts` | Novo E2E |

---

## 10. O que **não** mudo

- HMAC, `make-callback`, `test-make-webhook` — intocados.
- Confetes, banner verde, status real, lógica de rascunhos — preservados.
- Schema `instagram_posts` — só uso `generation_metadata` (jsonb existente).

---

## Resumo executivo (não-técnico)

1. Clicar em **Gerar com IA** cria legenda + imagem ao mesmo tempo (quadrada para feed, vertical para reels).
2. Se a imagem demorar mais de 15s, a legenda já fica disponível e a imagem continua tentando em segundo plano.
3. Reels traz **3 cards extras**: Roteiro do Avatar (com [pausa]/[ênfase]), Legendas de Tela e Gancho de Retenção — cada um com botão de copiar que vira ✓ verde.
4. **Nota de Potencial Viral** (0-100) aparece com animação subindo — dopamina visual.
5. **Aviso DSV automático** se a IA esquecer "pagamento antes do protocolo".
6. Sugestão de **Próximo Post** para criar jornadas sequenciais que viciam o cliente.
7. **Mockup do iPhone** muda de quadrado para vertical com transição suave ao trocar Feed↔Reels.
8. **Banner amarelo** avisa quando você está sem posts para amanhã, com botão "Gerar agora".
9. **Auto-limpeza** apaga imagens de posts publicados há mais de 30 dias — sua conta fica sempre no plano free.
10. **Modo Econômico** nas configurações: gera só texto por padrão para poupar créditos.
11. **Teste automatizado** garante que HTML cru nunca mais vaza na tela.

