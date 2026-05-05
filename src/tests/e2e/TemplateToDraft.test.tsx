/**
 * E2E — Fluxo "Usar este modelo" → rascunho aberto no Acelera IA.
 *
 * Blinda 4 cenários sem tocar em arquivos de produção:
 *   1. Store aceita templateId não-UUID sem violar o constraint do Postgres.
 *   2. Store persiste templateId UUID válido sem perdas.
 *   3. Click no card dinâmico cria o draft e navega para
 *      /agenda/acelera-ia?tab=drafts&draftId=<id>.
 *   4. RevisaoHumanaBlock abre o Drawer pré-preenchido antes do select() resolver.
 *   5. Template com campos extras carrega title e copy completos instantaneamente.
 */

  it("Cenário 5: Template com prompts/campos extras carrega title e copy completos antes do select resolver", async () => {
    const DRAFT_ID = "bbbbbbbb-1111-2222-3333-444444444444";
    
    // Simulando um template que veio de um formulário com campos extras (prompts)
    const seedItem: any = {
      id: DRAFT_ID,
      title: "Título com Prompt Extra",
      copy: "Conteúdo gerado com base em campos extras (Ex: Público-alvo, Tom de voz)",
      prompt: "Público: Empreendedores, Tom: Inspirador", // Campo extra
      category: "Template",
      status: "draft",
      lifecycle: "draft",
      sentAt: Date.now(),
      templateId: "tpl-complex-1",
      alerts: [],
      suggestions: [],
      score: 0,
      scoreTone: "low",
      copyHistory: [],
      extraFields: {
        targetAudience: "Empreendedores",
        tone: "Inspirador"
      }
    };

    // Defere o retorno do select
    let releaseSelect!: () => void;
    selectResolver.current = () =>
      new Promise((resolve) => {
        releaseSelect = () =>
          resolve({
            data: [
              {
                id: DRAFT_ID,
                title: seedItem.title,
                copy: seedItem.copy,
                pipeline_stage: "draft",
                created_at: new Date().toISOString(),
              },
            ],
            error: null,
          });
      });

    // Injeta no store ANTES de renderizar o bloco, simulando o que o sendToReview fez
    useRevisaoHumanaStore.setState(
      (s) => ({ ...s, items: { [DRAFT_ID]: seedItem }, isLoading: true }),
      false,
    );

    renderWithProviders(<RevisaoHumanaBlock initialSelectedId={DRAFT_ID} />);

    // Valida que o Título e Copy (mesmo sendo complexos/gerados por prompts) aparecem na hora
    const drawer = screen.getByTestId("drawer");
    expect(within(drawer).getByText("Título com Prompt Extra")).toBeInTheDocument();
    expect(within(drawer).getByText(/Conteúdo gerado com base em campos extras/)).toBeInTheDocument();

    // Libera o select para limpar o estado de loading interno (se houver)
    releaseSelect();
    await waitFor(() => expect(selectSpy).toHaveBeenCalled());
  });

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
  type Mock,
} from "vitest";
import { render, screen, waitFor, fireEvent, cleanup, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterProvider,
  createRouter,
  createRootRoute,
  createRoute,
  createMemoryHistory,
  Outlet,
  useSearch,
} from "@tanstack/react-router";

/* ---------------------------------------------------------------- */
/* Mocks de módulos                                                  */
/* ---------------------------------------------------------------- */

const FIXED_INSERT_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

/** Captura do payload enviado ao .insert(). */
const insertSpy = vi.fn();
/** Permite reconfigurar o retorno do select() por cenário. */
const selectResolver: { current: () => Promise<{ data: any[]; error: null }> } = {
  current: async () => ({ data: [], error: null }),
};
const selectSpy = vi.fn();
const updateSpy = vi.fn();
const eqSpy = vi.fn();
const orderSpy = vi.fn();

vi.mock("@/integrations/supabase/client", () => {
  const builder: any = {};
  builder.insert = (rows: any) => {
    insertSpy(rows);
    const row = rows?.[0] ?? rows;
    return {
      select: () =>
        Promise.resolve({
          data: [
            {
              ...row,
              id: FIXED_INSERT_ID,
              created_at: new Date("2026-05-05T12:00:00Z").toISOString(),
            },
          ],
          error: null,
        }),
    };
  };
  builder.select = (...a: any[]) => {
    selectSpy(...a);
    return builder;
  };
  builder.order = (...a: any[]) => {
    orderSpy(...a);
    return selectResolver.current();
  };
  builder.update = (...a: any[]) => {
    updateSpy(...a);
    return builder;
  };
  builder.eq = (...a: any[]) => {
    eqSpy(...a);
    return Promise.resolve({ data: {}, error: null });
  };

  return {
    supabase: {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-test" } } }),
        getSession: vi.fn().mockResolvedValue({
          data: { session: { user: { id: "user-test" } } },
        }),
      },
      from: vi.fn(() => builder),
      rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
    },
  };
});

/* sonner — captura toasts. */
vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    loading: vi.fn(() => "toast-id"),
    warning: vi.fn(),
    message: vi.fn(),
    dismiss: vi.fn(),
  }),
}));

/* dynamic-templates — força 1 template determinístico. */
const DETERMINISTIC_TEMPLATE = {
  id: "tpl-determ-1",
  kind: "legenda_pronta" as const,
  category: "educational" as const,
  post_type: "feed" as const,
  name: "Modelo Teste",
  hook: "Hook teste",
  caption: "Conteúdo do modelo de teste",
  hashtags: ["#a", "#b", "#c"],
};

vi.mock("@/lib/dynamic-templates", () => ({
  generateDynamicTemplates: () => [DETERMINISTIC_TEMPLATE],
}));

/* generation-context — fingerprint estável. */
vi.mock("@/lib/generation-context", () => ({
  buildGenerationContext: () => ({
    fingerprint: "fp-test",
    is_adapted: true,
    company_name: "Test Co",
    niche: "marketing",
    core_offer: "social media",
  }),
}));

/* agenda-api — apenas hooks/exports usados pela página de templates. */
vi.mock("@/lib/agenda-api", () => ({
  useContentProfile: () => ({
    data: {
      is_adapted: true,
      niche: "marketing",
      core_offer: "social media",
      company_name: "Test Co",
    },
    isLoading: false,
  }),
  useTemplates: () => ({ data: [] }),
  useCreateTemplate: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteTemplate: () => ({ mutateAsync: vi.fn() }),
  CATEGORY_META: {
    educational: { label: "Educativo", color: "#6366f1", emoji: "📘" },
    engagement: { label: "Engajamento", color: "#ec4899", emoji: "💬" },
    inspirational: { label: "Inspirador", color: "#f59e0b", emoji: "✨" },
    sales: { label: "Vendas", color: "#10b981", emoji: "💰" },
  },
}));

/* Sub-componentes pesados / irrelevantes para esta cobertura. */
vi.mock("@/components/agenda/ModelosNavigation", () => ({
  ModelosNavigation: () => null,
}));
vi.mock("@/components/acelera/RevisaoDrawer", () => ({
  RevisaoDrawer: ({ item }: any) =>
    item ? (
      <div data-testid="drawer">
        <h3>{item.title}</h3>
        <p>{item.copy}</p>
      </div>
    ) : null,
}));
vi.mock("@/hooks/useRevisaoSync", () => ({
  useRevisaoSync: () => undefined,
}));

/* ---------------------------------------------------------------- */
/* Imports após os mocks                                             */
/* ---------------------------------------------------------------- */

import { useRevisaoHumanaStore } from "@/stores/revisaoHumanaStore";
import { Route as TemplatesRoute } from "@/routes/agenda.templates";
import { RevisaoHumanaBlock } from "@/components/acelera/RevisaoHumanaBlock";
import { toast } from "sonner";

/* ---------------------------------------------------------------- */
/* Helpers de render                                                 */
/* ---------------------------------------------------------------- */

const capturedSearch: { current: any } = { current: null };

function buildRouter() {
  const rootRoute = createRootRoute({
    component: () => <Outlet />,
  });

  const templatesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/agenda/templates",
    component: (TemplatesRoute as any).options.component,
  });

  const aceleraRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/agenda/acelera-ia",
    validateSearch: (s: Record<string, unknown>) => ({
      tab: typeof s.tab === "string" ? s.tab : undefined,
      draftId: typeof s.draftId === "string" ? s.draftId : undefined,
    }),
    component: function AceleraStub() {
      const search = useSearch({ strict: false });
      capturedSearch.current = search;
      return <div data-testid="acelera-stub">acelera</div>;
    },
  });

  const tree = rootRoute.addChildren([templatesRoute, aceleraRoute]);
  return createRouter({
    routeTree: tree,
    history: createMemoryHistory({ initialEntries: ["/agenda/templates"] }),
    defaultPendingMs: 0,
    scrollRestoration: false,
  });
}

function renderWithProviders(node: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

/* ---------------------------------------------------------------- */
/* Setup / teardown                                                  */
/* ---------------------------------------------------------------- */

let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  // jsdom não implementa window.scrollTo; stub para evitar console.error
  // disparado pelo scroll-restoration do TanStack Router.
  window.scrollTo = vi.fn() as any;
  capturedSearch.current = null;
  selectResolver.current = async () => ({ data: [], error: null });
  useRevisaoHumanaStore.setState(
    {
      items: {},
      inflight: {},
      isLoading: false,
      isRegeneratingByBlockId: {},
      syncTick: 0,
      lastSync: Date.now(),
      lastAiError: null,
      aiAttempts: 0,
      aiCooldownUntil: null,
      fallbackUsedCount: 0,
    },
    false,
  );
  consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  // Não devemos engolir erros silenciosos.
  expect(consoleErrorSpy).not.toHaveBeenCalled();
  consoleErrorSpy.mockRestore();
});

/* ---------------------------------------------------------------- */
/* Cenários                                                          */
/* ---------------------------------------------------------------- */

describe("Template → Draft (E2E)", () => {
  it("Cenário 1: sendToReview aceita templateId não-UUID e blinda contra erro de UUID", async () => {
    const result = await useRevisaoHumanaStore.getState().sendToReview({
      sourceId: "template-tpl-educativo-61+00:00-1777998461383",
      title: "T1",
      copy: "C1",
      templateId: "tpl-educativo-61",
    });

    if (!result.ok) throw new Error("expected ok result");
    expect(result.created).toBe(true);

    expect(insertSpy).toHaveBeenCalledTimes(1);
    const payload = insertSpy.mock.calls[0][0][0];
    expect(payload.template_id).toBeNull();
    expect(payload.source_post_id).toBeNull();
    // content_source preserva o id textual original (templateId, fallback sourceId).
    expect(payload.content_source).toBe("tpl-educativo-61");

    expect(result.item.title).toBe("T1");
    expect(result.item.copy).toBe("C1");
  });

  it("Cenário 2: sendToReview com templateId UUID válido persiste UUID intacto", async () => {
    const VALID_UUID = "11111111-2222-4333-8444-555555555555";
    const VALID_SOURCE_UUID = "99999999-8888-4777-8666-555555555555";

    const result = await useRevisaoHumanaStore.getState().sendToReview({
      sourceId: VALID_SOURCE_UUID,
      title: "T2",
      copy: "C2",
      templateId: VALID_UUID,
    });

    if (!result.ok) throw new Error("expected ok result");
    const payload = insertSpy.mock.calls[0][0][0];
    expect(payload.template_id).toBe(VALID_UUID);
    expect(payload.source_post_id).toBe(VALID_SOURCE_UUID);
    expect(payload.content_source).toBe(VALID_UUID);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("Cenário 3: clique em 'Usar este modelo' cria draft e navega para /agenda/acelera-ia?tab=drafts&draftId=<id>", async () => {
    const router = buildRouter();
    renderWithProviders(<RouterProvider router={router} />);

    const useBtn = await screen.findByRole("button", {
      name: /usar este modelo/i,
    });
    fireEvent.click(useBtn);

    await waitFor(() => expect(insertSpy).toHaveBeenCalled());
    const payload = insertSpy.mock.calls[0][0][0];
    expect(payload.title).toBe(DETERMINISTIC_TEMPLATE.name);
    expect(payload.copy).toBe(DETERMINISTIC_TEMPLATE.caption);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/agenda/acelera-ia");
    });
    expect(capturedSearch.current?.tab).toBe("drafts");
    expect(capturedSearch.current?.draftId).toBe(FIXED_INSERT_ID);

    const successCalls = (toast.success as Mock).mock.calls.flat().join(" ");
    expect(successCalls).toMatch(/Motor de Conteúdo/i);

    // Garantir que NÃO caímos em 404 / errorComponent.
    expect(screen.queryByText(/404/)).toBeNull();
    expect(screen.getByTestId("acelera-stub")).toBeInTheDocument();
  });

  it("Cenário 4: RevisaoHumanaBlock abre Drawer pré-preenchido antes do select resolver", async () => {
    const DRAFT_ID = FIXED_INSERT_ID;

    const seedItem: any = {
      id: DRAFT_ID,
      sourceId: "tpl-determ-1",
      title: DETERMINISTIC_TEMPLATE.name,
      copy: DETERMINISTIC_TEMPLATE.caption,
      thumbnail: "https://example.com/x.png",
      format: "Instagram Feed",
      category: "Template",
      prompt: "",
      promptAutoGenerated: true,
      score: 0,
      scoreTone: "low",
      cta: null,
      offer: null,
      creativeType: "Geral",
      alerts: [],
      suggestions: [],
      status: "draft",
      lifecycle: "draft",
      sentAt: Date.now(),
      regenCount: 0,
      copyHistory: [],
      templateId: "tpl-determ-1",
    };

    // Defere o retorno do select para validar a abertura "instantânea".
    let releaseSelect!: () => void;
    selectResolver.current = () =>
      new Promise((resolve) => {
        releaseSelect = () =>
          resolve({
            data: [
              {
                id: DRAFT_ID,
                title: seedItem.title,
                copy: seedItem.copy,
                thumbnail: seedItem.thumbnail,
                format: "Instagram Feed",
                category: "Template",
                pipeline_stage: "draft",
                created_at: new Date().toISOString(),
                content_source: "tpl-determ-1",
              },
            ],
            error: null,
          });
      });

    useRevisaoHumanaStore.setState(
      (s) => ({ ...s, items: { [DRAFT_ID]: seedItem }, isLoading: true }),
      false,
    );

    renderWithProviders(<RevisaoHumanaBlock initialSelectedId={DRAFT_ID} />);

    // Drawer pré-preenchido aparece imediatamente, antes do select resolver.
    const drawer = screen.getByTestId("drawer");
    expect(within(drawer).getByText(DETERMINISTIC_TEMPLATE.name)).toBeInTheDocument();
    expect(within(drawer).getByText(DETERMINISTIC_TEMPLATE.caption)).toBeInTheDocument();

    // O fetchItems do efeito de mount disparou o select.
    await waitFor(() => expect(selectSpy).toHaveBeenCalled());

    // Liberamos o select e o conteúdo continua disponível.
    releaseSelect();
    await waitFor(() =>
      expect(
        within(screen.getByTestId("drawer")).getByText(DETERMINISTIC_TEMPLATE.caption),
      ).toBeInTheDocument(),
    );

    const infoCalls = (toast.info as Mock).mock.calls.flat().join(" ");
    expect(infoCalls).not.toMatch(/não encontrado/i);
  });
});
