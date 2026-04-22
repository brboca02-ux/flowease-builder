

# Bloco 2 Premium: Outlet Robusto + Skeletons com Shimmer + Active States Animados + URL State

Implementação focada **só no Bloco 2** (UI/UX da navegação), conforme você pediu. Os blocos 3 (Buffer real), 4 (auth persistente) e os incrementos (AI variator, grid preview, hashtags Joinville) ficam para depois — não vou misturar tudo numa única entrega para não quebrar nada.

---

## 1. Outlet robusto em `agenda.tsx`

Já existe `<Outlet />` no layout. Vou endurecer para evitar layout-shift e perda de scroll:

- Header (56px) + tab nav (40px) = `shrink-0`, sempre visíveis.
- `<main>` com `overflow-y-auto` próprio (`<Outlet />` dentro) — quando a lista de posts cresce, o menu não some.
- `notFoundComponent` no layout: mantém header + abas, troca só o miolo por "Página da agenda não encontrada → voltar para Calendário".

## 2. Skeleton com shimmer (não pulse genérico)

### 2.1 Componente novo `src/components/ui/shimmer.tsx`

CSS puro (sem framer-motion para skeleton — overhead desnecessário):
```text
gradient-x animation 1.4s linear infinite
background: linear-gradient(90deg, muted 0%, muted/40 50%, muted 100%)
background-size: 200% 100%
```
Acessível: `aria-busy="true"`, `role="status"`, `<span className="sr-only">Carregando</span>`.

### 2.2 Skeletons que **espelham o layout final** (zero CLS)

3 variantes específicas, não genéricas:

- `<MonthGridSkeleton />` — grid 7×5 com células de mesma altura/border-radius dos `PostCard` reais.
- `<DayTimelineSkeleton />` — 4 linhas horizontais com bolinha de hora + retângulo de card.
- `<SettingsCardSkeleton />` — 3 cards empilhados com headers e 4 linhas de input cada.

### 2.3 `defaultPendingComponent` no router

Em `src/router.tsx`: detecta a rota matched via `useMatch` e renderiza o skeleton certo. Fallback genérico (3 cards shimmer) se não bater.

`defaultPendingMs: 200` (não pisca skeleton em rotas <200ms — evita "flash de loading").
`defaultPendingMinMs: 400` (se aparecer, fica no mínimo 400ms — evita pisca-pisca).

## 3. Active states animados (sliding indicator)

### 3.1 Tab nav com indicador deslizante

Em `agenda.tsx`, substituir o `border-b-2` estático por um indicador animado:

- Cada `<TabLink>` registra sua `ref` em um `Map`.
- Hook `useActiveTabRect()` lê `getBoundingClientRect()` da aba ativa via `useMatch({ strict: false })`.
- `<motion.div layoutId="agenda-tab-indicator" />` desliza (spring suave: `stiffness: 380, damping: 30`).
- Cor: `bg-primary`, altura `2px`, posicionado absoluto no fundo do nav.

`framer-motion` já está nas deps (verifico — se não, adiciono).

### 3.2 Active state hierárquico correto

Hoje `activeOptions={{ exact: false }}` em `/agenda` faz **todas** as abas ficarem ativas quando você está em `/agenda/hoje`. Correção:

- Aba "Calendário" (`/agenda`): `exact: true`.
- Demais abas: `exact: true` na própria.
- Botão pai do header (logo "Agenda Instagram"): destaca em qualquer rota `/agenda/*` usando `useMatch({ from: '/agenda', shouldThrow: false })`.

### 3.3 Header com 2 mundos (Agenda / Fluxos)

Adicionar dois pílulas no header (já que removemos `/login` e `/fluxos` é peer da agenda):
```text
[ ⚡ AutoFlow ]   [ Agenda Instagram | Fluxos Visuais ]
```
Mesmo `layoutId` para indicador deslizante entre os dois mundos.

## 4. Search params persistidos (URL como estado)

### 4.1 `validateSearch` em `src/routes/index.tsx` (AgendaPlanner)

Schema com `@tanstack/zod-adapter`:
```ts
{
  view: fallback(z.enum(['month','week']), 'month').default('month'),
  month: fallback(z.number().int().min(0).max(11), <atual>),
  year: fallback(z.number().int().min(2024).max(2030), <atual>),
  status: fallback(z.enum(['all','draft','scheduled','posted','error']), 'all').default('all'),
}
```

### 4.2 `retainSearchParams` global

Em `__root.tsx`: `middlewares: [retainSearchParams(['view','status'])]` — F5 mantém filtros, navegar entre abas mantém preferências.

### 4.3 `stripSearchParams` para defaults

URL fica limpa: `?status=draft` aparece, mas `?status=all` não polui.

### 4.4 Hooks dos componentes

- `MonthGrid` lê `Route.useSearch()` para `month/year` em vez de state local.
- Botões `<` `>` navegam via `useNavigate({ search: prev => ({...prev, month: prev.month + 1}) })`.
- Filtro de status no header da agenda atualiza URL → query react-query refetch automático via `queryKey: ['posts', search]`.

## 5. Race condition: botões com `disabled` durante navegação

Adicionar hook `useIsNavigating()` que escuta `router.subscribe('onBeforeNavigate'/'onResolved')`. Botões de mudar mês/filtro ficam `disabled` durante navegação para evitar 5 cliques seguidos disparando 5 invalidations.

## 6. NotFound no nível do layout

`notFoundComponent` em `agenda.tsx`:
```text
[Header preservado]
[Tabs preservadas]
─────────────────
   📭 Esta página da agenda não existe
   [Voltar ao calendário]
```

Em `__root.tsx` o `notFoundComponent` global pega URLs fora de `/agenda/*` e `/fluxos`.

---

## Arquivos alterados / criados

```text
NOVOS:
+ src/components/ui/shimmer.tsx                    (animação CSS reutilizável)
+ src/components/agenda/skeletons/MonthGridSkeleton.tsx
+ src/components/agenda/skeletons/DayTimelineSkeleton.tsx
+ src/components/agenda/skeletons/SettingsCardSkeleton.tsx
+ src/hooks/use-is-navigating.tsx                  (router subscribe)

ALTERADOS:
~ src/routes/agenda.tsx          (Outlet em area scroll própria, indicator
                                  animado, exact correto, notFoundComponent,
                                  pílulas Agenda/Fluxos no header)
~ src/routes/index.tsx           (validateSearch view/month/year/status,
                                  consome via useSearch em vez de useState)
~ src/routes/__root.tsx          (retainSearchParams global)
~ src/router.tsx                 (defaultPendingComponent inteligente,
                                  defaultPendingMs/MinMs)
~ src/components/agenda/MonthGrid.tsx        (usa Route.useSearch + useNavigate)
~ src/components/agenda/AgendaPlanner.tsx    (props vindas de search params)
~ src/styles.css                 (keyframes shimmer)
```

## Limites honestos deste bloco

- **Sem framer-motion para skeletons** — só para o sliding indicator (300 LOC vs 30 LOC). CSS gradient bate o resultado pra esqueleto.
- **Mobile**: indicador deslizante funciona, mas em telas <640px abas viram scroll horizontal (sem stack vertical hoje).
- **Não vou tocar em `MediaUploader.tsx`** (Web Worker / .webp) — fica para o Bloco 3 junto com a publicação real.
- **Não vou implementar `linkIdentity` do Supabase agora** — fica para o Bloco 4.
- **Filtro `status=all` ainda faz query única no Supabase** — sem paginação. Funciona até ~500 posts; depois precisa cursor pagination (fora deste bloco).
- **`defaultPendingComponent` por rota** depende de `useMatch` funcionar em modo "qualquer rota". Se TanStack v1.x não suportar bem, fallback é skeleton genérico universal (sem regressão).

## Ordem de execução

1. `shimmer.tsx` + 3 skeletons específicos.
2. `defaultPendingComponent` + timings no router.
3. `validateSearch` + `retainSearchParams` + consumo nos componentes.
4. Sliding indicator + active states corrigidos.
5. `notFoundComponent` no layout da agenda.
6. `useIsNavigating` em botões críticos.

