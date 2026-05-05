## Objetivo

Blindar com testes automatizados o fluxo **"Usar este modelo" → rascunho aberto no Acelera IA**, garantindo que:
- a store aceita `templateId` não-UUID sem erro de Postgres,
- a navegação leva ao `/agenda/acelera-ia?tab=drafts&draftId=...`,
- o Drawer abre pré-preenchido com o conteúdo do template.

Nenhum arquivo de produção é alterado.

## Arquivo

**Novo:** `src/tests/e2e/TemplateToDraft.test.tsx`

Stack: Vitest + React Testing Library + TanStack Router em memória. Padrão de mocks reaproveitado de `src/components/acelera/__tests__/AceleraPipeline.test.tsx`.

## Mocks compartilhados (topo do arquivo)

- `vi.mock("@/integrations/supabase/client", ...)` — chain `from().insert().select()` retornando linha sintética com `id` UUID determinístico, `select().order()` retornando `[]` por padrão (sobrescrito por cenário com `mockResolvedValueOnce`), `auth.getUser` retornando `user-test`.
- Captura do payload do `insert` via `vi.fn()` espião exposto no escopo do arquivo (`insertSpy`) para asserts do conteúdo persistido.
- `vi.mock("sonner", () => ({ toast: { success: vi.fn(), loading: vi.fn(), error: vi.fn(), info: vi.fn() } }))`.
- `vi.mock("@/lib/agenda-api", ...)` — exporta `useContentProfile` retornando perfil adaptado (`is_adapted: true`, `niche: "marketing"`, `core_offer: "social media"`, `company_name: "Test Co"`), além de re-exportar `CATEGORY_META`, `useTemplates`, `useCreateTemplate`, `useDeleteTemplate`, `Post`, `PostType` (stubs vazios suficientes para render).
- `vi.mock("@/lib/dynamic-templates", ...)` — opcional: força `generateDynamicTemplates` a retornar 1 template determinístico `{ id: "tpl-determ-1", name: "Modelo Teste", caption: "Conteúdo do modelo de teste", hashtags: ["#a"], post_type: "feed", category: "educational", kind: "legenda_pronta", hook: "Hook teste" }` para estabilidade do cenário 3.
- `beforeEach`: `vi.clearAllMocks()` + `useRevisaoHumanaStore.setState({ items: {}, inflight: {}, isLoading: false }, false)` + `localStorage.clear()`.
- `afterEach`: assertar que `console.error` não foi chamado (spy + restore).

## Cenários

### Cenário 1 — `sendToReview` aceita templateId não-UUID
- Chama `useRevisaoHumanaStore.getState().sendToReview({ sourceId: "template-tpl-educativo-61+00:00-1777998461383", title: "T1", copy: "C1", templateId: "tpl-educativo-61" })`.
- Asserts: `result.ok === true`, `result.created === true`; primeiro arg do `insertSpy` contém `template_id: null`, `source_post_id: null`, `content_source: "tpl-educativo-61"` (cai no fallback `item.templateId || item.contentSource || item.sourceId`); `result.item.copy === "C1"`, `result.item.title === "T1"`.

### Cenário 2 — `sendToReview` com templateId UUID válido
- UUID: `"11111111-2222-4333-8444-555555555555"`.
- Assert: `insertSpy` chamado com `template_id === <UUID>`, `content_source === <UUID>`, sem chamadas em `toast.error`.

### Cenário 3 — Click "Usar este modelo" no card dinâmico
- Monta TanStack Router em memória com:
  - `__root` (Outlet),
  - `/agenda/templates` → componente real importado (`TemplatesPage` via `import { Route as TemplatesRoute } from "@/routes/agenda.templates"`); como o `createFileRoute` retorna o objeto Route, registramos via `routeTree` manual reaproveitando `Route.options.component`.
  - `/agenda/acelera-ia` → stub que captura `useSearch()` num ref externo (`capturedSearch`).
- `createMemoryHistory({ initialEntries: ["/agenda/templates"] })`, `createRouter({ routeTree, history })`, `<RouterProvider router={router} />` dentro de `QueryClientProvider`.
- Aguarda card "Modelo Teste" via `findByText`. Clica botão `getByRole("button", { name: /usar este modelo/i })`.
- Asserts: `insertSpy` chamado com `title: "Modelo Teste"`, `copy: "Conteúdo do modelo de teste"`; `await waitFor(() => expect(router.state.location.pathname).toBe("/agenda/acelera-ia"))`; `capturedSearch.current.tab === "drafts"`; `capturedSearch.current.draftId === <id retornado pelo insert mock>`; `toast.success` chamado com string contendo `"Motor de Conteúdo"`.

### Cenário 4 — Drawer abre pré-preenchido
- Configura `supabase.from("creative_drafts").select().order` para resolver com a row do template (após pequena defer via `Promise.resolve().then`).
- `useRevisaoHumanaStore.setState({ items: { [DRAFT_ID]: seedItem }, isLoading: true })` com `seedItem.title = "Modelo Teste"`, `copy = "Conteúdo do modelo de teste"`.
- Renderiza `<RevisaoHumanaBlock initialSelectedId={DRAFT_ID} />`.
- Asserts síncronos: `screen.getByText("Modelo Teste")` aparece imediatamente (Drawer aberto via `selectedId` inicial). 
- `await waitFor(() => expect(supabaseFromSelectSpy).toHaveBeenCalled())`.
- `await screen.findByText("Conteúdo do modelo de teste")` (sobrevive ao re-render pós-select).
- Assert: `toast.info` NÃO foi chamado com `/não encontrado/i`.

## Detalhes técnicos críticos

- O `insertSpy` é capturado apertando: `const insertSpy = vi.fn().mockImplementation((rows) => ({ select: () => Promise.resolve({ data: [{ ...rows[0], id: FIXED_INSERT_ID, created_at: new Date().toISOString() }], error: null }) }))`. `from("creative_drafts")` retorna `{ insert: insertSpy, select: selectSpy, update: vi.fn().mockReturnThis().mockResolvedValue({ data: {}, error: null }), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis() }` com `select` configurável por cenário.
- `selectSpy` para cenário 4 expõe `mockResolvedValue` reconfigurável via referência exportada.
- Para evitar carregar todo o pipeline pesado no cenário 3, mocka-se `@/lib/dynamic-templates` retornando 1 template; isso elimina dependência de `buildGenerationContext`.
- `ModelosNavigation` é mockado para renderização passiva: `vi.mock("@/components/agenda/ModelosNavigation", () => ({ ModelosNavigation: () => null }))`.
- `Tabs` shadcn já tem `defaultValue="profile"`, então o card aparece direto sem clique extra.

## Como rodar

```
bunx vitest run src/tests/e2e/TemplateToDraft.test.tsx
```

## Riscos / fora do escopo

- Não cobre rede real nem RLS Postgres — somente comportamento React + store + roteamento.
- Mock de `dynamic-templates` desacopla do gerador real; mudanças semânticas no gerador não são cobertas aqui (já existem em `TemplatesNiche.test.tsx`).
- Se a label do botão mudar, ajustar regex `/usar este modelo/i`.
- Custom Templates (cenário extra possível) ficam fora — o caminho passa pelo mesmo `useTemplate`, então é coberto indiretamente.
