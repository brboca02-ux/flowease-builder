

# Enterprise-Grade: Routes + Auth + Buffer Real Publishing

Plano executivo cobrindo os 4 blocos da sua auditoria — corrigir o build quebrado, blindar rotas/UX, integrar o Buffer Profile ID `69e6cfc0031bfa423c26596b` com publicação real, e prevenir os erros silenciosos que você listou (webp, rate limit, "now: true").

---

## Bloco 1 — Corrigir build (routeTree.gen.ts) sem cair no loop de sobrescrita

**Causa raiz confirmada:** o arquivo `src/routeTree.gen.ts` está vazio/ausente. O plugin do TanStack Router (`@tanstack/router-plugin/vite`) regenera automaticamente, mas precisa de **um trigger de salvamento** em qualquer route file para disparar.

**Ação:**
1. Recriar `src/routeTree.gen.ts` manualmente com as 8 rotas atuais (sem `/login`), seguindo exatamente o formato que o plugin gera — assim ele aceita como "válido" e só atualiza incrementalmente nas próximas mudanças (sem apagar nada).
2. Adicionar comentário no topo: `// auto-generated, edits will be overwritten` — sinaliza intenção e evita confusão futura.

**Anti-loop de sobrescrita:** o plugin só sobrescreve quando detecta inconsistência. Se o arquivo já bate com o estado real do `src/routes/`, ele apenas valida. Não vamos editar o tree depois — toda mudança de rota será via criar/renomear arquivo em `src/routes/`.

**Case sensitivity:** todos os arquivos atuais já estão em lowercase (`agenda.health.tsx`, `agenda.hoje.tsx`). OK para Linux/Cloudflare Workers.

---

## Bloco 2 — Outlet + 404 + Skeleton + Active States

### 2.1 Garantir `<Outlet />` em `agenda.tsx`

Verificar que `src/routes/agenda.tsx` (layout pai) renderiza `<Outlet />`. Se faltar, sub-rotas (`/agenda/settings`, `/agenda/hoje`) silenciosamente não renderizam.

### 2.2 NotFound global + per-route

- `src/routes/__root.tsx` já tem `notFoundComponent` ✅
- Adicionar `notFoundComponent` em `agenda.tsx` para 404 dentro do layout da agenda (mantém sidebar/header).

### 2.3 PendingComponent (skeleton) global

No `router.tsx`, adicionar `defaultPendingComponent` com skeleton elegante (3 cards cinza pulsantes) — evita flash branco em rota lenta.

### 2.4 Active states corretos no header

`src/routes/agenda.tsx` header com 2 abas (Agenda/Fluxos) — usar `<Link activeProps>` + `activeOptions={{ exact: false }}` para que `/agenda/settings` ainda destaque "Agenda".

### 2.5 Search params persistidos (filtros da agenda)

Adicionar `validateSearch` em `src/routes/index.tsx` (AgendaPlanner) com Zod:
```ts
{ month: number, year: number, view: 'month'|'week' }
```
F5 mantém filtro. Usa `fallback()` do `@tanstack/zod-adapter`.

---

## Bloco 3 — Buffer real (Profile ID `69e6cfc0031bfa423c26596b`)

### 3.1 Salvar Profile ID

O secret `BUFFER_DEFAULT_PROFILE_ID` **já existe** no projeto. Vou conferir/atualizar para `69e6cfc0031bfa423c26596b` se ainda não estiver com esse valor (via `add_secret` se necessário).

`BUFFER_ACCESS_TOKEN` também já está configurado ✅ (não é o Profile ID — você está certo, são coisas diferentes).

### 3.2 Publicação real (já existe `buffer-api.server.ts`)

Vou auditar e endurecer:

**a) Server function `publishPostNow(postId)`** — chama `POST https://api.bufferapp.com/1/updates/create.json` com:
```json
{
  "profile_ids[]": "69e6cfc0031bfa423c26596b",
  "text": "<caption + hashtags>",
  "media": { "photo": "<url assinada do bucket>" },
  "now": true
}
```
O `now: true` é **crítico** — sem isso vai pra fila do Buffer e fica parado.

**b) Validação pré-publicação:**
- **Formato de imagem:** rejeita `.webp` no client (componente `MediaUploader.tsx`) e converte server-side se necessário usando `<canvas>` no navegador antes do upload (sem `sharp` que não roda em Workers).
- **Aspect ratio:** já existe `media-validation.ts`. Bloquear publish se inválido (Reels precisa 9:16, Feed 1:1 ou 4:5).
- **Caption length:** Instagram = 2200 chars max. Bloquear no editor.

**c) Rate limit awareness:** UI mostra "8/10 posts agendados no Buffer este mês" (free plan) consultando `GET /profiles/{id}/updates/pending.json`. Banner amarelo aos 9, vermelho aos 10.

**d) Retry logic:** server function com 3 tentativas, backoff exponencial (1s, 4s, 16s). Falha definitiva → status `error` + `error_message` na tabela `instagram_posts`, badge vermelho com tooltip detalhado.

### 3.3 Webhook de confirmação `/api/public/buffer-webhook`

Já existe, mas vou garantir:
- Verificação HMAC com `BUFFER_WEBHOOK_SECRET`
- Atualiza `instagram_posts.status` para `posted` + `published_confirmed_at`
- Cria `post_events` row com payload completo

### 3.4 UX do "Publicar agora" (PostDetailPanel)

```text
[Publicar agora] → confirma modal "Vai publicar pra @dsvsolucoes (Instagram). Continuar?"
                 → botão vira spinner "Enviando ao Buffer..." (3-5s)
                 → toast: "✓ Publicado em @dsvsolucoes (Instagram)"
                 → chip do post atualiza em realtime (sent_to_buffer → posted)
```

Se erro:
```text
toast vermelho: "Erro: imagem precisa ser JPG/PNG. [Trocar mídia]"
post salvo localmente como draft + retry agendado em 5min (cron já existe)
```

---

## Bloco 4 — Auth Guard honesto (sem login obrigatório)

Você removeu `/login`, mas RLS exige `auth.uid()`. Solução já implementada na sessão anterior: **anonymous sign-in automático** no `AuthProvider`. Vou:

1. Confirmar que `supabase.auth.signInAnonymously()` é chamado no mount se não houver sessão.
2. Adicionar `beforeLoad` no `__root.tsx` que **aguarda** a sessão estar pronta antes de renderizar (evita race condition onde queries disparam sem `auth.uid()`).
3. Botão discreto no header "Salvar progresso" (sem fluxo completo agora — só placeholder com tooltip "Em breve: vincule email para acessar de outros dispositivos").

---

## Arquivos alterados / criados

```text
NOVOS:
+ supabase/migrations/...ensure_anonymous_auth.sql   (idempotente, garante anon enabled)

ALTERADOS:
~ src/routeTree.gen.ts                  (recriado com 8 rotas, sem /login)
~ src/router.tsx                        (defaultPendingComponent skeleton)
~ src/routes/__root.tsx                 (beforeLoad aguarda sessão anon)
~ src/routes/agenda.tsx                 (garantir <Outlet/>, activeOptions, notFound)
~ src/routes/index.tsx                  (validateSearch para month/year/view)
~ src/lib/auth.tsx                      (anon sign-in robusto + estado pronto)
~ src/lib/buffer-api.server.ts          (now: true, retry exponencial, validações)
~ src/components/agenda/MediaUploader.tsx  (rejeitar .webp, converter client-side)
~ src/components/agenda/PostDetailPanel.tsx (modal confirmação + spinner + toast)
~ src/components/agenda/BufferConnectionBanner.tsx (contador 8/10 posts)
```

---

## Ordem de execução

1. **Recriar `routeTree.gen.ts`** → desbloqueia build imediatamente.
2. **Verificar `<Outlet/>` + skeleton + 404** → UX não quebra.
3. **Auth anônimo robusto** → backend funciona sem fricção.
4. **Buffer real com `now: true` + validações** → primeiro post de verdade.
5. **Polish** (rate limit counter, retry, search params).

---

## Limites assumidos (honestos)

- **Conversão webp → jpg client-side**: usa `<canvas>` (perde EXIF, qualidade 92%). Para algo melhor seria server-side com WASM, fica fora deste escopo.
- **Anonymous → conta real com merge**: só placeholder. Migrar posts entre user_ids exige fluxo dedicado.
- **Mobile**: calendário continua desktop-first (≥1024px). Mobile vê lista vertical.
- **Buffer free plan**: limite real é 10 posts/canal — UI avisa, não burla.
- **Retry**: 3 tentativas. Falha após isso = manual (botão "Tentar de novo" no card de erro).

