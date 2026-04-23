

# Diagnóstico + Plano Estratégico — Piloto Automático (Acelera IA + Ecossistema Atual)

Atuando como assessor sênior. Diagnóstico crítico do que já existe + plano executável para implementar o módulo Acelera IA aprovado, integrando-o ao ecossistema (Trend Scanner, AutoPilot, Make.com, AutoFlow).

---

## 1. Diagnóstico geral (direto)

O projeto tem **base sólida**: TanStack Start + Lovable Cloud, RLS em todas tabelas, fluxo SSE já validado no `scrape-trend`, AutoPilot com cron, Make.com integrado, Trend Scanner DSV refatorado. Mas hoje há **3 fragilidades estruturais** que vão quebrar quando o Acelera IA entrar:

1. **Acopla­mento ao Lovable AI Gateway sem fallback** — todo pipeline (texto, imagem, análise) depende de 1 fornecedor. Rate limit (429) ou créditos (402) param a operação inteira.
2. **Sem fila persistente de jobs** — geração em lote hoje viveria só na memória do edge function (limite ~50s no Cloudflare Worker). Lote de 24 imagens não cabe em 1 request.
3. **Storage sem limpeza** — bucket `post-media` cresce indefinidamente; `acelera-creatives` vai piorar (até 48 imagens/lote). Sem TTL, custo escala linear.

UX hoje: TabNav da `/agenda` tem 11 abas — saturado. Adicionar "Acelera IA" exige hierarquia (sub-nav ou destacar como "novo módulo").

## 2. Problemas encontrados

### Técnico
| # | Problema | Impacto |
|---|---|---|
| T1 | Edge functions Cloudflare têm timeout duro de ~30s grátis / 50s pago | Lote >6 imagens estoura |
| T2 | SSE em CF Worker não garante entrega ordenada se o cliente reconecta | Estados de card podem ficar inconsistentes |
| T3 | Não há `pg_cron` worker para Acelera (atual só roda autopilot) | Sem retry assíncrono se browser fechar |
| T4 | `LOVABLE_API_KEY` único = single point of failure | 1 erro 402 trava texto + imagem |
| T5 | Tabelas sem `created_at` index em algumas queries | Slow scans quando `acelera_creatives` crescer |
| T6 | Browser FormData → base64 no client = bloqueia main thread em imagens >2MB | Jank perceptível |

### UX/UI
| # | Problema | Impacto |
|---|---|---|
| U1 | 11 tabs lado a lado → overflow horizontal em <1280px | Tabs somem em laptop comum |
| U2 | Nenhum onboarding para Acelera IA — usuário não sabe o que esperar | Abandono no primeiro uso |
| U3 | Sem feedback de custo estimado (quantos créditos = N imagens) | Usuário gera 48 e queima cota |
| U4 | Modal de prompt preview pode parecer "obstáculo" se mal apresentado | Fricção desnecessária |
| U5 | Cards de erro hoje em outros módulos não diferenciam erro recuperável vs fatal | Usuário não sabe se deve tentar de novo |

### Automação
| # | Problema | Impacto |
|---|---|---|
| A1 | Make.com é dependência externa não monitorada por health check próprio | Falha silenciosa |
| A2 | `auto-pilot-tick` e novo lote de criativos podem competir pelo mesmo rate-limit | Cascata de 429 |

## 3. Riscos e falhas futuras

- **R1** — Lote de 24 imagens com rate limit estrangulado: 6 cards ficam em "processing" para sempre se o browser reconectar e perder o stream. **Mitigação**: realtime (`postgres_changes`) como fallback automático, não opcional.
- **R2** — Custo de storage explode em 60 dias se cada usuário gerar 5 lotes/dia. **Mitigação**: bucket lifecycle (delete após 30 dias) + UI para "favoritar" criativos que sobrevivem ao TTL.
- **R3** — Identidade visual quebrar: Gemini-2.5-flash-image ignora instruções espaciais ~30% das vezes. **Mitigação**: prompt estruturado + validação automática pós-geração (segundo passo de IA verifica se layout está correto antes de marcar `done`).
- **R4** — Prompt injection via `productInfo` para vazar prompts de outros usuários. **Mitigação**: sanitização server-side (já no plano) + nunca incluir `system:` ou outros campos no prompt do usuário.
- **R5** — Realtime broadcast de `acelera_creatives` para usuário errado se RLS falhar. **Mitigação**: filtrar canal por `user_id=eq.{uid}`, nunca confiar só no policy.

## 4. Melhorias recomendadas (priorizadas)

### P0 — Bloqueante para Acelera IA funcionar
- **M1** Migração SQL: tabela + bucket + RLS + realtime publication + storage policies (1 arquivo).
- **M2** Edge function `generate-creative-batch` com **arquitetura híbrida**: SSE para feedback ao vivo + persistência slot-a-slot na tabela (fallback realtime). Concorrência semáforo 4. Retry 1× em 429/timeout. Sanitização anti-injection.
- **M3** Prompt estruturado com **invariantes de layout** (logo top-left, apresentador right, headline center, CTA bottom-center) explicitamente declarados — variações limitadas a cores/expressões/iluminação.
- **M4** Frontend: rota nova `/agenda/acelera-ia` + 11 componentes (panel, uploader com anotações SVG, prompt editor, variation toggles, modal de preview, summary header, progress bar, grid responsivo, card 4-estados, modal lupa).
- **M5** Validação client-side bloqueante (imagem ✓, produto ≥20ch, prompt ≥10ch, count 6–48, ≥1 variação) antes de abrir modal de preview.
- **M6** Tratamento explícito 429/402 com toast amigável e instrução de ação.

### P1 — Qualidade premium (mesma sprint)
- **M7** Modal "Lupa" no card `done`: imagem ampliada + prompt específico + botão regenerar slot.
- **M8** Realtime fallback automático: se SSE silencia >20s, conecta `supabase.channel` em `postgres_changes`.
- **M9** Botão "Voltar ao setup" preserva estado do grid (não regera).
- **M10** Reorganizar TabNav: agrupar tabs em 2 níveis (Conteúdo / Operação / Sistema) com indicador "Novo" em Acelera IA.
- **M11** Indicador de **custo estimado** ao lado do slider de quantidade ("~24 créditos").

### P2 — Próximos sprints
- **M12** `pg_cron` para limpeza: deletar `acelera_creatives` + storage objects >30 dias não favoritados.
- **M13** Coluna `is_favorite boolean` + UI estrela no card.
- **M14** Health check próprio do Make.com (já tem heartbeat — expandir para Acelera).
- **M15** Validação pós-geração: segundo prompt de IA confere se layout respeita invariantes; se não, retry automático.
- **M16** Botão "Aplicar este criativo a um post agendado" (integra Acelera ↔ Agenda).

## 5. Sugestões específicas para Lovable

- **L1** Usar `AnimatePresence` do framer-motion (já no projeto) para reveal de imagens (`scale 0.95→1` + fade 300ms) — sem dependência nova.
- **L2** Skeleton de processing com shimmer **dinâmico** colorizado pela variação (CSS `@keyframes` + `--accent` por card).
- **L3** Componentes `shadcn/ui` (já presentes) para Dialog, Slider, Toggle, Toast — zero dependência nova.
- **L4** Lovable AI Gateway com modelo `google/gemini-2.5-flash-image` (Nano Banana) — multimodal, suporta `image_url` na mesma chamada.
- **L5** `lovable-uploads` storage já existe — reutilizar para imagens de referência se o usuário não quiser bucket dedicado.
- **L6** Toast de erro 402 leva direto a Settings → Workspace → Usage (link relativo).

## 6. Próximos passos (ordem de execução)

1. **Aplicar migração SQL** — tabela `acelera_creatives` + bucket + RLS + realtime + storage policies.
2. **Criar edge function** `generate-creative-batch` (SSE + concorrência 4 + retry + sanitização + prompt estruturado).
3. **Registrar função** no `supabase/config.toml` com `verify_jwt = true`.
4. **Lib frontend**: `src/lib/prompt-sanitizer.ts` + `src/lib/acelera-api.ts`.
5. **11 componentes** em `src/components/acelera/`.
6. **Rota** `src/routes/agenda.acelera-ia.tsx` + adicionar tab "Acelera IA" em `src/routes/agenda.tsx` (com badge "Novo").
7. **Smoke test** manual: lote de 6 imagens, verificar SSE, recarregar página no meio (validar fallback realtime).

---

## Arquitetura final (texto)

```text
[ReferenceUploader] ──┐
[ProductInfoCard]   ──┼──> validateInputs() ──> PromptPreviewModal
[PromptAutoEditor]  ──┤        (P0/M5)              │
[VariationToggles]  ──┘                             │ confirmar
                                                    ▼
                                  POST /functions/v1/generate-creative-batch
                                                    │ JWT
                                                    ▼
                            ┌─── pre-insert N rows (queued) ───┐
                            │                                   │
                            │  semáforo concorrência=4          │
                            │  ┌─→ slot.processing → AI Gateway │
                            │  │     ├─ 429/timeout → retry 1× │
                            │  │     └─ done → upload storage  │
                            │  │              → update done    │
                            │  └─ SSE event push                │
                            └────────────┬──────────────────────┘
                                         │
        Frontend ◂── SSE stream (primary) ┤
                  ◂── postgres_changes ───┘ (fallback se SSE cair)
                         │
                         ▼
                   CreativeGrid (4 estados por card)
                         │
                         ▼
                   CreativePreviewModal (lupa + regerar slot)
```

## Resumo de impacto

- **16 arquivos novos**: 1 migração SQL, 1 edge function, 2 libs, 11 componentes, 1 rota
- **2 arquivos editados**: `src/routes/agenda.tsx` (+ tab), `supabase/config.toml` (+ função)
- **Sem breaking changes** em Trend Scanner, AutoPilot, Make.com, AutoFlow
- **Sem dependências novas** no `package.json`
- **Sem custos adicionais** além do uso normal do Lovable AI (créditos por imagem gerada)

