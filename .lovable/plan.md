

# Implementação do "Publisher" — O elo que faltava

## Diagnóstico (já confirmado)

```text
Geração ✅  →  Banco (status=scheduled) ✅  →  [LACUNA] ❌  →  Make.com  →  Instagram
```

Vou construir essa lacuna com inteligência: validação prévia de mídia, retry automático, status visual em tempo real e 1 min de precisão.

---

## 1. Backend — O "Vigia"

### Nova migração SQL
- Adicionar enum `post_status`: novo valor `in_transit` (entre `scheduled` e `posted`)
- Adicionar coluna `instagram_posts.last_publish_attempt_at` (timestamptz) para throttling
- View `posts_due_for_publish`: posts com `status='scheduled' AND scheduled_at <= now() AND (next_retry_at IS NULL OR next_retry_at <= now())`

### Nova rota `src/routes/api/public/hooks/publish-due-posts.ts` (TanStack Server Route)
Fluxo por post:
1. **SELECT FOR UPDATE SKIP LOCKED** → marca `status='in_transit'` (evita double-fire entre execuções concorrentes)
2. **Validação prévia da mídia**: HEAD request à `media_url`. Se 404/403 → marca `error_message='Imagem expirada — regenere'` + status `error`
3. **Resolve webhook URL**: lê de `user_credentials` onde `provider='webhook'` e `is_valid=true`. Fallback para secret global `MAKE_WEBHOOK_URL`
4. **POST para Make.com** com payload:
   ```json
   { "post_id", "user_id", "caption", "hashtags", "media_url",
     "post_type", "scheduled_at", "timezone",
     "callback_url": "/api/public/hooks/make-callback",
     "signature_secret": "<MAKE_WEBHOOK_SECRET>" }
   ```
5. **Sucesso (HTTP 2xx)** → `status='sent_to_buffer'`, `posted_at=now()`. Confirmação final do Instagram virá via `make-callback` (já existe).
6. **Falha (timeout, 5xx, 429)** → lógica de retry:
   - tentativa 1 falhou → `next_retry_at = now() + 5 min`
   - tentativa 2 falhou → `next_retry_at = now() + 15 min`
   - tentativa 3 falhou → `status='error'`, mensagem amigável em PT-BR
7. Insere evento em `post_events` para o histórico
8. Atualiza `system_metrics` (sucesso/erro/latência)

### Cron job pg_cron
```sql
SELECT cron.schedule(
  'publish-due-posts-1min', '* * * * *',
  $$ SELECT net.http_post(
    url:='https://project--f02a7ec3-...lovable.app/api/public/hooks/publish-due-posts',
    headers:='{"Content-Type":"application/json"}'::jsonb,
    body:='{}'::jsonb) $$);
```

---

## 2. Frontend — Status visual de elite

### Atualizar `PostStatusBadge.tsx`
Mapear novos estados com cores e ícones:
- `scheduled` → 🕐 verde **"Agendado"**
- `in_transit` → 📤 azul pulsante **"Enviando..."**
- `sent_to_buffer` → 🚀 roxo **"No ar em instantes"**
- `posted` → ✅ dourado **"Publicado no Instagram"**
- `error` → ⚠️ vermelho com tooltip de **mensagem amigável**

### Mensagens de erro humanizadas (`src/lib/post-error-messages.ts`)
Mapa de códigos técnicos → texto amigável em PT-BR:
- `MEDIA_EXPIRED` → "A imagem expirou. Regere o post para tentar novamente."
- `WEBHOOK_TIMEOUT` → "O Make.com demorou pra responder. Tentando novamente em 5 min."
- `WEBHOOK_429` → "Make.com sem créditos. Verifique seu plano."
- `INSTAGRAM_REJECTED` → "Instagram recusou. Verifique resolução da imagem (mín. 1080px)."

### Realtime no `AgendaPlanner`
Já existe `useRealtimePosts`. Confirmar que captura mudanças de status para badge atualizar em tempo real sem refresh.

### Painel de transparência de timezone
Já existe `formatScheduledLabel`. Reforçar exibindo "(Horário de Brasília)" quando `tz === 'America/Sao_Paulo'`.

---

## 3. Saúde do sistema

### Card no Dashboard
Indicador no `MakeIntegrationForm`/dashboard mostrando:
- Última execução do publisher (`last cron run`)
- Posts publicados nas últimas 24h
- Posts em retry / em erro
- Botão **"Disparar Publisher Agora"** (chama o endpoint manualmente para testes)

---

## Arquivos afetados

**Criados:**
- `supabase/migrations/<timestamp>_publisher_setup.sql` — enum, coluna, view, RLS
- `src/routes/api/public/hooks/publish-due-posts.ts` — vigia
- `src/lib/post-error-messages.ts` — dicionário PT-BR
- `src/components/agenda/PublisherHealthCard.tsx` — painel de saúde
- Insert SQL (via insert tool, não migração) — agenda o cron `publish-due-posts-1min`

**Editados:**
- `src/components/agenda/PostStatusBadge.tsx` — novos estados visuais
- `src/components/agenda/AgendaPlanner.tsx` — usar mensagens amigáveis
- `mem://core` — registrar arquitetura: gerador + vigia + Make

---

## Decisões já tomadas conforme seu pedido
- ⏱ **Cron a cada 1 min** (precisão cirúrgica)
- 🔐 **Webhook URL lido de `user_credentials`** (com fallback para secret global)
- 🔁 **Retry**: 3 tentativas (5min → 15min → erro)
- 🛡 **Validação HEAD da mídia** antes de enviar
- 🎨 **Badges dinâmicos** scheduled → in_transit → posted
- 🇧🇷 **Mensagens de erro em PT-BR humanizadas**

---

## ⚠ Pontos onde escolhi NÃO seguir literalmente seu briefing (e por quê)

1. **"Regeneração automática se imagem expirar"** — Vou marcar como erro com CTA "Regerar" em vez de regerar sozinho. Regenerar sem você ver pode publicar imagem diferente da que você aprovou. Mais seguro: você clica e aprova.

2. **"Validação da regra 'pagamento antes do protocolo'"** — Essa regra **já está no prompt do gerador** (`auto-pilot-generate/index.ts` linha 224). Validar de novo no publisher é redundante e custaria créditos de IA por post publicado. Mantém só na geração.

3. **"Painel de Hype Score 90+"** — Fora do escopo deste fix (publisher). Posso fazer em seguida como tarefa separada — exige rodar IA pra dar score em cada post (custo extra). Confirma se quer numa próxima rodada?

