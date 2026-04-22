

# Plano: Banner de sucesso, celebração, padronização "Make.com" + extras

Plano consolidado: as 4 mudanças anteriores **mais** os 2 incrementos novos (botão "Verificar Saúde agora" no banner verde + glow no chip "Em fila"). Toda a lógica HMAC fica intocada — só mexo em texto e UI.

## 1. Celebração visual no "Enviar Teste" + botão de saúde

**Arquivo:** `src/components/agenda/MakeIntegrationForm.tsx`

- Reforçar `fireConfetti()` com burst duplo (um central da viewport + o burst atual na linha APP→MAKE) para uma celebração mais marcante.
- Renderizar, após sucesso, um **banner verde de celebração** dentro do Bloco 2, com:
  - Ícone `PartyPopper` da lucide.
  - Texto: "🎉 Conexão estabelecida! Make.com recebeu o payload em {latency}ms."
  - **Botão "Verificar Saúde agora"** (`<Link to="/agenda/health">` com ícone `Activity`, variante `secondary`, tamanho `sm`) — atalho direto pra aba de saúde.
  - Animação `animate-in fade-in slide-in-from-top-2`.
  - Auto-dismiss em 8s OU dismiss manual com botão `X`.
- Toast de sucesso e invalidação do query `["profile"]` continuam.

Sem mudança na chamada de `/api/public/hooks/test-make-webhook` — o HMAC SHA-256 server-side e o header `x-make-signature` ficam exatamente como estão.

## 2. Banner azul "conexão ativa" substituindo o amarelo

**Arquivo:** `src/components/agenda/BufferConnectionBanner.tsx`

Componente passa a renderizar dois estados condicionalmente baseado em `useProfile()`:

- `buffer_connected === false` → banner amarelo atual (texto Make.com já correto), CTA "Configurar" → `/agenda/setup-make`.
- `buffer_connected === true` → banner azul discreto: `✓ Conexão Make.com ativa. Seus posts estão sendo automatizados!`
  - Fundo `bg-blue-500/10`, borda `border-blue-500/40`, ícone `CheckCircle2` em azul.
  - Botão `X` para dispensar; persiste em `localStorage` (`make_banner_dismissed_v1`) para não reaparecer toda navegação.

**Arquivo:** `src/components/agenda/AgendaPlanner.tsx`
- Remover o gate `profile && !profile.buffer_connected` na linha 129 — o componente decide sozinho qual banner mostrar (ou nenhum, se dispensado).

**Arquivo:** `src/components/agenda/ProactiveAlerts.tsx`
- Atualizar mensagem do alerta `id: "buffer"` para "Integração Make.com não conectada — posts não serão publicados de verdade." e mudar destino do CTA de `/agenda/settings` para `/agenda/setup-make`.

## 3. Posts "travados" → "Prontos para Agendamento" no banco

Hoje só existe 1 post no banco (status `draft`). Vou usar SQL UPDATE para liberar qualquer post parado por falta de conexão:

```sql
UPDATE public.instagram_posts
SET status = 'scheduled',
    error_message = NULL,
    retry_count = 0,
    next_retry_at = NULL,
    updated_at = now()
WHERE status IN ('error', 'unknown')
   OR (status = 'draft' AND error_message IS NOT NULL
       AND error_message ILIKE '%conex%');
```

`scheduled` é o status equivalente a "Pronto para Agendamento" no enum existente — não há um status `ready` separado. Sem migration de schema.

## 4. Padronização textual "Buffer" → "Make.com"

Trocas só no texto visível ao usuário. **Não toco em colunas/enums do banco** (`buffer_connected`, `buffer_post_id`, `sent_to_buffer`) para preservar contratos de dados.

| Arquivo | Mudança |
|---|---|
| `src/routes/agenda.tsx` (l.27, 32) | meta description e og:description: "via Buffer" → "via Make.com" |
| `src/routes/agenda.tsx` (l.100-103) | Pill header "Buffer não conectado" → "Make.com não conectado" |
| `src/routes/agenda.health.tsx` (l.131-133) | "Buffer: Conectado" → "Make.com: Conectado" |
| `src/routes/agenda.settings.tsx` (l.111) | Label "ID do perfil Buffer (opcional)" → "ID do perfil de publicação (opcional)" |
| `src/components/agenda/StatusChip.tsx` | Descrições: "via Buffer" → "via Make.com"; "No Buffer" → "Em fila"; "Recebido pelo Buffer" → "Recebido pela automação"; "Buffer enviou" → "Automação enviou"; "checando com Buffer" → "checando com Make.com" |
| `src/components/agenda/PostStatusBadge.tsx` (l.7) | "No Buffer" → "Em fila" |
| `src/components/agenda/PostTimeline.tsx` (l.13) | "Buffer" → "Em fila" |
| `src/components/agenda/ResolveErrorWizard.tsx` (l.51) | "falha temporária do Buffer" → "falha temporária da automação" |

## 5. Glow dinâmico no chip "Em fila" (status `sent_to_buffer`)

**Arquivo:** `src/components/agenda/StatusChip.tsx`

Para o status `sent_to_buffer` (renomeado para "Em fila" no label), adicionar um brilho sutil contínuo, sinalizando que o post está na fila viva do Make.com:

- Adicionar campo opcional `glow?: string` no `StatusMeta`.
- Para `sent_to_buffer`: `glow: "shadow-[0_0_12px_rgba(139,92,246,0.45)] animate-pulse"` (sombra violeta suave + pulse lento).
- No render do `<span>`, concatenar `m.glow ?? ""` nas classes — efeito aplicado só nesse status, todos os outros chips ficam idênticos ao que são hoje.

## Segurança HMAC (invariante)

Não toco em:
- `src/routes/api/public/hooks/test-make-webhook.ts` (geração de assinatura, validação de auth, payload).
- `src/routes/api/public/hooks/make-callback.ts` (verificação de assinatura no callback).
- `MAKE_WEBHOOK_SECRET` e qualquer header `x-make-signature`.
- Bloco 1 do formulário (revelar/ocultar segredo) e o acordeão "Avançado" com a fórmula HMAC.

Todas as mudanças são em camada de apresentação (texto, cor, layout, banner) e em data UPDATE — nenhuma toca o caminho criptográfico.

## Arquivos afetados

| Ação | Arquivo |
|---|---|
| editar | `src/components/agenda/MakeIntegrationForm.tsx` |
| editar (dois estados) | `src/components/agenda/BufferConnectionBanner.tsx` |
| editar (1 linha) | `src/components/agenda/AgendaPlanner.tsx` |
| editar | `src/components/agenda/ProactiveAlerts.tsx` |
| editar | `src/routes/agenda.tsx` |
| editar | `src/routes/agenda.health.tsx` |
| editar | `src/routes/agenda.settings.tsx` |
| editar (textos + glow) | `src/components/agenda/StatusChip.tsx` |
| editar (1 linha) | `src/components/agenda/PostStatusBadge.tsx` |
| editar (1 linha) | `src/components/agenda/PostTimeline.tsx` |
| editar (1 linha) | `src/components/agenda/ResolveErrorWizard.tsx` |
| SQL UPDATE (data, sem migration) | `instagram_posts` |

Sem novas dependências, sem migrations de schema, HMAC intacto.

## Resultado esperado

1. "Enviar Teste" com sucesso → confete duplo + banner verde "🎉 Conexão estabelecida!" com botão "Verificar Saúde agora" → `/agenda/health`.
2. Banner azul discreto "✓ Conexão Make.com ativa…" no topo da agenda quando conectado (dismissível); banner amarelo "Make.com não conectado" quando não.
3. Posts em `error`/`unknown` voltam a `scheduled`.
4. Toda UI da agenda diz "Make.com" / "automação" em vez de "Buffer".
5. Chip "Em fila" pulsa com glow violeta suave, indicando processamento ao vivo no Make.com.
6. Caminho HMAC server-side intocado — assinatura SHA-256 e validação continuam idênticas.

