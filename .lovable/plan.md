

# AutoFlow Agenda v3 — Nível SaaS Premium

Refinamentos finais sobre o v2. Foco: **veracidade absoluta de status**, **validação de mídia compatível com Instagram**, **inteligência real de conteúdo**, **produção em massa** e **observabilidade**.

> **Nota:** rate limiting fica de fora — o backend ainda não tem primitivos próprios para isso.

## 1. Status com confirmação assíncrona + timeout

Nova máquina de estados:

```text
draft → scheduled → publishing → sent_to_buffer → awaiting_confirmation → posted
                         │             │                    │
                         └─► error     └─► (timeout 30min) ─┴─► unknown
```

Schema delta em `instagram_posts`:
- `awaiting_since timestamptz` (marca quando virou `awaiting_confirmation`)
- `status` enum ganha `awaiting_confirmation` e `unknown`

Cron `check-buffer-status` (5min):
- Promove `sent_to_buffer → awaiting_confirmation` após 1ª verificação sem `service_update_id`.
- Se `awaiting_since < now() - 30min` → status `unknown` + evento + alerta no dashboard ("Resolver" abre modal de reconciliação manual).

## 2. Reconciliação diária

Novo cron `reconcile-buffer-daily` (1x/dia, 03:00 UTC):
- Busca todos os posts em `sent_to_buffer | awaiting_confirmation | unknown` dos últimos 7 dias.
- Para cada, consulta `GET /updates/{buffer_post_id}` no Buffer.
- Atualiza estado real (`posted` se confirmado, `error` se Buffer descartou, `unknown` se sumiu).
- Grava evento `reconciled` com diff antes/depois.

Sem isso, drift entre nosso DB e o Buffer cresce silenciosamente.

## 3. Validação de mídia profissional (não só HEAD)

`MediaUploader` faz validação client + edge, antes do upload final:

| Check | Regra |
|---|---|
| MIME real | `file.type ∈ {image/jpeg, image/png, video/mp4, video/quicktime}` |
| Tamanho | Imagem ≤ 8MB, vídeo ≤ 100MB |
| Resolução mínima | Imagem ≥ 320×320, vídeo ≥ 600×600 |
| Aspect ratio por tipo | Feed: 1:1, 4:5, 1.91:1 · Reels/Stories: 9:16 (tolerância ±2%) |
| Duração vídeo | Reels 3–90s, Stories 1–60s, Feed 3–60s |

Detecção:
- Imagem: `<img>` em memória → `naturalWidth/Height`.
- Vídeo: `<video preload="metadata">` → `videoWidth/Height/duration`.
- MIME: `file.type` + magic bytes (primeiros 12 bytes via `slice().arrayBuffer()`) para evitar spoofing de extensão.

Erros mostram **exatamente** qual regra falhou e qual a regra esperada. Edge function `publish-to-buffer` revalida (defesa em profundidade).

## 4. Score híbrido (heurística + IA)

`QualityScoreV3` combina:

**Heurísticas determinísticas (60 pts)** — calculadas client-side, sem IA:
- Hook nas primeiras 125 chars: presença de número, pergunta ou afirmação curta (15)
- Pergunta no corpo (sinal de engajamento): 10
- CTA detectado por regex (comente/salve/marque/clique/link na bio): 10
- Diversidade de hashtags: 3 nicho + 5 médio + 5 amplo = 15
- Estrutura: ≥ 2 quebras de linha, ≤ 4 linhas seguidas sem espaço: 10

**Avaliação IA (40 pts)** — relevância + alinhamento ao nicho.

Total /100. Heurísticas evitam que IA "engane IA" — IA não consegue inflar nota nas dimensões objetivas.

## 5. Timezone visível sempre

Em todo lugar que mostra horário:

```text
18:00  (Seg, 21 abr)
GMT-3 · Horário de Brasília
```

Helper `formatScheduledLocal(date, tz)` em `src/lib/timezone.ts` retorna `{ time, date, tzLabel, offset }`. Usado em cards, dashboard, editor, e-mails de erro.

## 6. IA com memória semanal

`generate-post-ai` e `generate-week-strategy` recebem contexto:
- Últimos 10 posts publicados do usuário (caption + tipo + hashtags).
- Posts agendados na mesma semana.

Prompt instrui: "Mantenha continuidade narrativa. Não repita o mesmo gancho/hashtags dos últimos 10. Crie variação temática."

Tabela `user_content_profile` (1:1 com user):
- `niche text`, `voice_tone text`, `target_audience text`, `signature_phrases text[]`, `forbidden_topics text[]`
- Configurada em `/agenda/settings`. Injetada em todo prompt de geração.

## 7. Hashtag performance tracking

Tabela `hashtag_performance`:
```text
id, user_id, hashtag, used_count, last_used_at, avg_post_score, last_post_status
```

- Cada vez que um post é agendado, incrementa `used_count` e atualiza `last_used_at`.
- Quando post vira `posted`, atualiza `avg_post_score` com o score final (média móvel).
- `HashtagsInput` mostra ranking ao sugerir: ⭐ usadas com bom score, ⏸️ não usadas há 14+ dias (boas para rotação), ⛔ usadas nos últimos 3 dias (cooldown).

## 8. Dashboard "Hoje" → Centro de Comando

Adições à `/agenda/hoje`:
- **Próximo post**: countdown ao vivo "Publica em 02:14:33" com thumb.
- **Alertas proativos** (banner topo, dismissable):
  - "Token Buffer expira em 5 dias — Reconectar"
  - "3 posts sem mídia para amanhã — Resolver"
  - "Horário 12:00 vazio nos próximos 2 dias"
- **Cards de erro** com botão **"Resolver"** que abre wizard:
  1. Mostra `error_message` em linguagem simples
  2. Sugere ação (re-upload mídia / regenerar legenda / tentar novamente)
  3. Executa correção sem sair do dashboard
- **Métricas** (últimos 30 dias): taxa de sucesso de publicação (% `posted` / total `scheduled`), tempo médio `scheduled → posted`, top 5 erros agrupados.

## 9. Produção em massa

### Modo Lote
Botão `📋 Modo Lote` no calendário ativa seleção múltipla:
- Click em slots seleciona/desseleciona.
- Toolbar fixa aparece: `[Editar em massa] [Duplicar] [Excluir] [Mudar status]`.
- Editor em lote: campos viram "manter individual" ou "aplicar a todos" (checkbox por campo).

### Duplicar
Botão `[Duplicar]` em todo PostCard e dentro do editor:
- Copia tudo exceto `id`, `scheduled_at`, `status` (vira `draft`), `buffer_post_id`.
- Abre seletor de slot vazio para colar.

### Templates reutilizáveis
Tabela `post_templates`:
```text
id, user_id, name, caption_template, hashtags, post_type, created_at
```
- Botão `💾 Salvar como template` no editor.
- Aba `📚 Templates` no editor: lista + botão "Usar" preenche editor atual.
- Suporta variáveis `{tema}`, `{data}` substituídas no momento do uso.

## 10. Anti-erro invisível: Pre-flight simulation

Antes de mudar status para `scheduled`, edge function `preflight-check`:
- Revalida mídia (HEAD + MIME)
- Valida caption (tamanho, hashtags ≤ 30)
- Verifica conexão Buffer ativa (cache 60s)
- Detecta conflito de horário (já existe post no mesmo `scheduled_at`)
- Detecta hashtags em cooldown

Falha → não agenda, mostra modal "Não foi possível agendar" com checklist do que corrigir. Usuário nunca descobre erro só na hora de publicar.

## 11. Observabilidade

Tabela `system_metrics` (agregada por hora via cron):
```text
hour, total_attempts, total_success, total_error, total_unknown,
avg_latency_ms, top_error_codes jsonb
```

Rota `/agenda/health` (admin do próprio usuário, não global):
- Gráfico de taxa de sucesso (últimos 7 dias)
- Tempo médio de publicação
- Lista de erros por código
- Status atual: Buffer connected? Última publicação OK?

## 12. Modo Automático (opt-in)

Toggle em `/agenda/settings`: **"🤖 Piloto automático semanal"**
- Toda Domingo 20:00, edge function `auto-pilot-weekly` roda:
  1. Verifica se semana seguinte tem < 21 posts agendados
  2. Chama `generate-week-strategy` para preencher slots vazios
  3. Cria como `draft` (não `scheduled` direto — segurança)
  4. Envia notificação in-app: "21 posts criados como rascunho. Revise antes de agendar."
- Usuário tem controle final, mas elimina trabalho repetitivo.

## Arquivos novos/alterados (delta sobre v2)

```text
NOVOS:
+ supabase/migrations/<ts>_agenda_v3.sql
    - status enum + awaiting_confirmation + unknown
    - awaiting_since, hashtag_performance, user_content_profile,
      post_templates, system_metrics
+ supabase/functions/reconcile-buffer-daily/index.ts
+ supabase/functions/preflight-check/index.ts
+ supabase/functions/auto-pilot-weekly/index.ts
+ supabase/functions/aggregate-metrics/index.ts        (cron horário)
+ src/lib/media-validation.ts                          (MIME magic bytes + dims)
+ src/lib/timezone.ts                                  (formatScheduledLocal)
+ src/components/agenda/QualityScoreV3.tsx             (heurística + IA)
+ src/components/agenda/BatchModeToolbar.tsx
+ src/components/agenda/BatchEditPanel.tsx
+ src/components/agenda/DuplicateButton.tsx
+ src/components/agenda/TemplatesTab.tsx
+ src/components/agenda/SaveAsTemplateButton.tsx
+ src/components/agenda/NextPostCountdown.tsx
+ src/components/agenda/ProactiveAlerts.tsx
+ src/components/agenda/ResolveErrorWizard.tsx
+ src/components/agenda/HashtagPerformanceBadge.tsx
+ src/routes/agenda.health.tsx
+ src/routes/agenda.templates.tsx                      (gerenciador de templates)

ALTERADOS:
~ supabase/functions/publish-to-buffer/index.ts        (revalida mídia + status novo)
~ supabase/functions/check-buffer-status/index.ts      (timeout 30min → unknown)
~ supabase/functions/generate-post-ai/index.ts         (memória últimos 10 posts +
                                                        user_content_profile)
~ supabase/functions/generate-week-strategy/index.ts   (continuidade narrativa)
~ src/components/agenda/MediaUploader.tsx              (validação completa pré-upload)
~ src/components/agenda/HashtagsInput.tsx              (badges de performance)
~ src/components/agenda/PostStatusBadge.tsx            (7 estados visuais)
~ src/components/agenda/PostTimeline.tsx               (5 pontos: scheduled →
                                                        publishing → sent → awaiting → posted)
~ src/components/agenda/PostCard.tsx                   (botão duplicar +
                                                        seleção em modo lote)
~ src/components/agenda/PostEditorPanel.tsx            (templates + duplicar +
                                                        score v3 + horário local)
~ src/routes/agenda.hoje.tsx                           (countdown + alertas +
                                                        métricas + resolver)
~ src/routes/agenda.settings.tsx                       (content_profile + auto-pilot)
~ src/lib/agenda-api.ts                                (templates, performance, métricas)
```

## Setup necessário (delta)

1. **Webhook Buffer**: configurar URL `https://<projeto>.lovable.app/api/buffer-webhook` no painel do Buffer + secret `BUFFER_WEBHOOK_SECRET`.
2. **Content Profile**: usuário preenche nicho/tom/audiência uma vez para a IA ter contexto.
3. Demais setup do v2 mantido (login, connector Buffer, migração).

## Resposta direta aos pontos do feedback

| Crítica | Endereçado por |
|---|---|
| `awaiting_confirmation` + timeout | §1 (estado novo + 30min → unknown) |
| Webhook não 100% confiável | §2 (reconciliação diária) |
| Score IA enganando IA | §4 (60 pts heurística determinística) |
| Validação mídia incompleta | §3 (MIME real + dims + aspect ratio + duração) |
| Timezone confuso | §5 ("18:00 GMT-3" sempre visível) |
| IA sem memória | §6 (últimos 10 posts no prompt + content_profile) |
| Clusters simples demais | §7 (performance tracking real) |
| Dashboard fraco | §8 (countdown + alertas + resolver + métricas) |
| Falta produção em massa | §9 (modo lote + duplicar + templates) |
| Anti-erro invisível | §10 (preflight-check) |
| Sem monitoramento | §11 (`system_metrics` + `/agenda/health`) |
| Modo automático | §12 (auto-pilot opt-in) |

## Fora de escopo (próxima onda)

- Repost inteligente baseado em performance histórica
- Análise de sentimento dos comentários (precisa Meta Insights)
- A/B testing de captions
- Geração de imagem por IA integrada ao editor
- Notificações push/email (apenas in-app por enquanto)

