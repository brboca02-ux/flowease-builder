

# Plano: Formulário Visual de Integração com Make.com

Substituir a página textual `/agenda/setup-make` por um formulário visual interativo de 3 blocos com teste real de webhook, LED de saúde e feedback ao vivo.

## Estrutura final da página

```text
/agenda/setup-make
├─ Header
│   ├─ Título + subtítulo
│   └─ MakeHealthLED  ⚪ Não configurado · 🟡 Aguardando teste · 🟢 Operacional
│
├─ MakeStatusCard (componente já existente, polling 60s)
│
├─ Bloco 1 — Sua Assinatura de Segurança  🛡️ ShieldCheck
│   ├─ Input password read-only com "••••••••" (MAKE_WEBHOOK_SECRET no server)
│   ├─ Botão "olho" para revelar (com confirmação "Tem certeza?")
│   └─ Badge ✅ "Segredo ativo e protegendo seus dados"
│
├─ Bloco 2 — Onde a Mágica Acontece  ☁️ CloudUpload
│   ├─ Input URL para o webhook do Make (persistido em localStorage)
│   ├─ Botão "Enviar Teste"
│   ├─ Animação pulse + confetti sutil em sucesso (canvas-confetti)
│   ├─ Resultado inline: status code, latência, preview do response
│   └─ Botão "Limpar Configuração" (rodapé)
│
├─ Bloco 3 — Mapeamento Visual (De-Para)  🏷️ Tags
│   ├─ Tabela com pills coloridas:
│   │     📝 Caption       → {{1.caption}}      ✅
│   │     🖼️ Media URL    → {{1.media_url}}    ✅ + validador HEAD
│   │     #️⃣ Hashtags    → {{1.hashtags}}     ✅
│   │     🆔 Post ID      → {{1.post_id}}      ✅
│   │     📅 Scheduled at → {{1.scheduled_at}}  ✅
│   ├─ Botão "Copiar payload de exemplo"
│   └─ Aviso amarelo se URL pública falhar:
│       "⚠️ URL inacessível. Verifique se o bucket 'post-media' está PUBLIC."
│
└─ Acordeão "Avançado" (fechado por padrão)
    ├─ SQL do cron job
    ├─ Payload JSON cru (sucesso + erro)
    ├─ Fórmula HMAC manual `{{ sha256(toString(...), env.MAKE_WEBHOOK_SECRET) }}`
    └─ Tabs Sucesso/Erro com bodies de exemplo
```

## Endpoint novo

**`src/routes/api/public/hooks/test-make-webhook.ts`** — POST autenticado

- Recebe `{ webhook_url: string }`, valida com Zod (`https://`, max 500).
- Monta payload de exemplo, calcula HMAC SHA-256 com `MAKE_WEBHOOK_SECRET` server-side.
- Faz `fetch` ao webhook do Make com header `x-make-signature`.
- Retorna `{ ok, status_code, latency_ms, response_preview }`.
- O secret nunca sai do servidor; o cliente apenas dispara o teste.

Payload enviado:
```json
{
  "post_id": "00000000-0000-0000-0000-000000000000",
  "user_id": "test-user",
  "caption": "Teste de integração Lovable → Make.com",
  "media_url": "https://placehold.co/1080x1080.png",
  "media_type": "image",
  "hashtags": ["#teste", "#integracao"],
  "scheduled_at": "<ISO agora>"
}
```

## Componentes novos

| Arquivo | Responsabilidade |
|---|---|
| `src/components/agenda/MakeIntegrationForm.tsx` | Orquestra os 3 blocos + acordeão |
| `src/components/agenda/MakeHealthLED.tsx` | LED ⚪🟡🟢, lê `/infra-status` |
| `src/components/agenda/MakeMappingTable.tsx` | Tabela De-Para + validador HEAD da Media URL |

## Persistência

- **Webhook URL**: `localStorage["make_webhook_url"]` (per-user, client-only). O Make é quem chama `/make-callback`; o app não precisa guardar a URL no banco para operar.
- **Secret**: continua como secret do servidor (`MAKE_WEBHOOK_SECRET`). UI mostra apenas mascarado.

## Dependência nova

- `canvas-confetti` (~3kb) para o confete sutil em sucesso.

## Reaproveitamento

- `MakeStatusCard` (status do último callback) — sem mudanças, integrado ao topo.
- `Accordion` shadcn já existe — usado para o bloco "Avançado".

## Arquivos afetados

| Ação | Arquivo |
|---|---|
| reescrever | `src/routes/agenda.setup-make.tsx` |
| criar | `src/components/agenda/MakeIntegrationForm.tsx` |
| criar | `src/components/agenda/MakeHealthLED.tsx` |
| criar | `src/components/agenda/MakeMappingTable.tsx` |
| criar | `src/routes/api/public/hooks/test-make-webhook.ts` |
| add dep | `canvas-confetti` + `@types/canvas-confetti` |

Sem migrations, sem novos secrets, sem mudanças de schema.

## Resultado esperado

Tempo de configuração cai de ~15 min (lendo passos) para ~3 min: cola URL → "Enviar Teste" → confete + LED 🟢 verde. Conteúdo técnico permanece auditável em "Avançado".

