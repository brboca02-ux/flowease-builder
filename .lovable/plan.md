

# Resolver: Webhook 410 + Posts Presos em Aprovação

## Diagnóstico (já confirmado no banco)

1. **Erro `Webhook respondeu 410`** (visível no card "Detalhes do post" da imagem): nenhum webhook salvo em `user_credentials` (`make_primary` / `make_backup` vazios). O sistema cai no fallback global `MAKE_WEBHOOK_URL` — que o Make.com já invalidou (cenário deletado/desativado).
2. **Calendário tem post mas Fila não mostra**: 15 posts estão com `pending_approval = true` (status `draft`/`scheduled`). O Calendário lista tudo, a Fila só mostra aprovados. Por isso a Fila aparece vazia.

## Plano de Ação (3 frentes)

### 🚨 Frente 1 — Banner Global de Webhook 410 (impede surpresas)
Criar componente **`WebhookHealthBanner`** que aparece no topo da Agenda (Mês + Fila + Aprovação) sempre que:
- Não exista nenhum webhook em `user_credentials` (`make_primary`/`make_backup`), **OU**
- O último heartbeat tenha `last_heartbeat_status = 'failed'`, **OU**
- Algum post recente tenha `error_message LIKE '%410%' OR 'WEBHOOK_GONE'`.

Conteúdo do banner (estética DSV — fundo vermelho/dourado, glassmorphism):
> ⚠ **Webhook do Make.com expirou (410 Gone).** Os posts agendados não conseguem publicar.
> [**Reconfigurar agora →**] (botão dourado que leva para `/agenda/setup-make`)

Inserir em: `AgendaPlanner.tsx` (topo, abaixo do `BufferConnectionBanner`) e `agenda.fila.tsx` (header da Fila).

### 🧹 Frente 2 — Limpar erro persistente do post afetado (botão "Tentar de novo")
No card "Detalhes do post" (PostDetailPanel), quando o post estiver com `error_message` contendo `410`/`WEBHOOK_GONE`/`WEBHOOK_NOT_CONFIGURED`:
- Substituir a toast vermelha por um aviso inline persistente com 2 ações:
  - **"Reconfigurar webhook"** → leva para `/agenda/setup-make`
  - **"Tentar publicar de novo"** (só fica ativo se houver webhook válido) → reseta `error_message=null`, `retry_count=0`, `status='scheduled'`, `scheduled_at=próximo minuto cheio`.

### ✅ Frente 3 — Toolbar "Aprovar Tudo" na rota `/agenda/aprovacao`
Adicionar barra de ações no topo da página de aprovação:
- **"Aprovar todos os 15"** (botão dourado) → marca `pending_approval=false` + `status='scheduled'` em massa, com `AlertDialog` de confirmação mostrando datas dos próximos 3 posts.
- **"Aprovar selecionados"** (se já houver checkboxes) ou checkbox individual nos cards.
- Após aprovar, toast: *"15 posts movidos para a Fila. Vigia executa o próximo em X min."* + redireciona para `/agenda/fila`.

## Detalhes Técnicos

| Arquivo | Mudança |
|---|---|
| `src/components/agenda/WebhookHealthBanner.tsx` | **NOVO** — query (`useQuery` 60s) checa `user_credentials` + posts recentes com erro 410. |
| `src/components/agenda/AgendaPlanner.tsx` | Importar `<WebhookHealthBanner />` no topo. |
| `src/routes/agenda.fila.tsx` | Importar `<WebhookHealthBanner />` no topo do header. |
| `src/components/agenda/PostDetailPanel.tsx` | Detectar `error_message` 410, renderizar `<Alert>` com ações Reconfigurar / Retry. |
| `src/routes/agenda.aprovacao.tsx` | Adicionar toolbar "Aprovar todos" + redireciona para `/agenda/fila`. |

### Hooks SQL utilizados (apenas leitura/escrita já permitida pelo RLS)
- `SELECT id, label, is_valid, last_heartbeat_status FROM user_credentials WHERE provider='webhook' AND user_id=auth.uid()`
- `SELECT id, error_message FROM instagram_posts WHERE error_message ILIKE '%410%' OR error_message='WEBHOOK_GONE' LIMIT 1`
- `UPDATE instagram_posts SET pending_approval=false, status='scheduled' WHERE pending_approval=true AND user_id=auth.uid()`

### Animação premium
- Banner entra com `framer-motion` (slide-down + glow dourado pulsante no ícone ⚠).
- "Aprovar todos" mostra confetti dourado + contador animado dos posts movidos para a Fila.

## Resultado Esperado

1. Você abre Agenda → vê imediatamente o banner vermelho com link direto para Setup Make.
2. Cola a nova URL do webhook em `/agenda/setup-make` → banner some.
3. Vai em `/agenda/aprovacao` → clica "Aprovar todos os 15" → todos caem na Fila.
4. Fila começa a publicar 1 por minuto via Vigia (cron `publish-due-posts`).

Sem mais "fila vazia" silenciosa, sem mais 410 escondido em toast.

