# Atualizar secrets do projeto remixado

Como você remixou o projeto, os secrets vieram vazios e precisam ser preenchidos com seus próprios valores antes que as integrações (IA, Buffer, Make.com, hooks internos) voltem a funcionar.

## O que vou fazer ao aprovar este plano

Vou abrir **um único formulário seguro** pedindo os 7 secrets de uma vez. Os valores são gravados criptografados e ficam disponíveis como variáveis de ambiente nas edge functions / server functions — eu nunca leio nem exponho os valores.

## Secrets solicitados

| Secret | Para que serve | Onde obter |
|---|---|---|
| `GEMINI_API_KEY` | Geração de conteúdo via Gemini (fallback fora do Lovable AI Gateway) | Google AI Studio → API keys |
| `BUFFER_ACCESS_TOKEN` | Publicação automática de posts no Instagram via Buffer | Buffer → Developers → Access Token |
| `BUFFER_DEFAULT_PROFILE_ID` | ID do perfil padrão do Buffer onde os posts são publicados | Buffer API → `/profiles.json` |
| `BUFFER_WEBHOOK_SECRET` | Validação HMAC dos callbacks que o Buffer envia | Definido por você (string aleatória ≥ 32 chars) |
| `MAKE_WEBHOOK_SECRET` | Validação HMAC dos callbacks do Make.com (`/api/public/hooks/make-callback`) | Definido por você (string aleatória ≥ 32 chars) |
| `MAKE_WEBHOOK_URL` | URL do cenário do Make.com que recebe posts prontos para publicar | Make.com → cenário → módulo Webhook → "Copy address" |
| `INTERNAL_HOOK_SECRET` | Autentica chamadas internas do pg_cron aos endpoints `/api/public/hooks/*` | Definido por você (string aleatória ≥ 32 chars) |

## Pontos de atenção

- Para os 3 segredos "definidos por você" (`BUFFER_WEBHOOK_SECRET`, `MAKE_WEBHOOK_SECRET`, `INTERNAL_HOOK_SECRET`) gere algo como `openssl rand -hex 32`. O mesmo valor precisa ser configurado também no Buffer / Make.com / função Vault (`internal.get_hook_secret`) para o HMAC bater.
- `INTERNAL_HOOK_SECRET` em especial deve coincidir com o valor armazenado no Vault interno usado por `verify_internal_hook_secret`; se já existe lá, use o mesmo aqui.
- `MAKE_WEBHOOK_URL` deve ser a URL **de produção** do seu cenário Make.com (não o "Run once").
- Após salvar, as edge functions já enxergam os novos valores na próxima chamada — não é necessário redeploy manual.
