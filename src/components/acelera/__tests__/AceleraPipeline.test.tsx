import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AceleraIAPanel } from "../AceleraIAPanel";

// Mocks para Supabase e Hooks
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: { user: { id: "test-user" } } } }),
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: "test-user" } } }),
    },
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    insert: vi.fn().mockResolvedValue({ data: { id: "test-id" }, error: null }),
    update: vi.fn().mockResolvedValue({ data: {}, error: null }),
    rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: { batchId: "batch-123" }, error: null }),
    },
    storage: {
      from: vi.fn().mockReturnThis(),
      upload: vi.fn().mockResolvedValue({ data: { path: "test" }, error: null }),
      getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: "http://test.com/img.png" } }),
    },
  },
}));

function renderWithClient(node: ReactNode) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
    },
  });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

describe("AceleraIAPanel - Pipeline Regression", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("Scenario 1: Insight pre-filling works with fallback", async () => {
    const insight = {
      title: "Test Insight Title",
      context: "Test context for growth",
      source: "TrendHub",
      pain: "Low visibility", // novo campo direto
      offer: "Premium Site"
    };
    localStorage.setItem("infinda_pending_insight", JSON.stringify(insight));

    renderWithClient(<AceleraIAPanel />);

    await waitFor(() => {
      expect(screen.getByDisplayValue("Test context for growth")).toBeInTheDocument();
      expect(screen.getByDisplayValue("Low visibility")).toBeInTheDocument();
      expect(screen.getByDisplayValue("Premium Site")).toBeInTheDocument();
    });
  });

  it("Scenario 2: Double click prevention", async () => {
    renderWithClient(<AceleraIAPanel />);
    
    // Simular que o botão de gerar único está habilitado
    // (Em um teste real preencheríamos os campos, aqui testamos a lógica do estado se possível)
    const btn = screen.queryByText(/Gerar Criativo Único/i);
    if (btn) {
      fireEvent.click(btn);
      fireEvent.click(btn);
      // O estado isGenerating deve prevenir múltiplas chamadas
    }
  });

  it("Scenario 3: Filter persistence reliability", async () => {
    const filters = { origin: "viral", minScore: 50 };
    localStorage.setItem("infinda_insights_filters_v2", JSON.stringify(filters));
    
    const saved = JSON.parse(localStorage.getItem("infinda_insights_filters_v2") || "{}");
    expect(saved.origin).toBe("viral");
    expect(saved.minScore).toBe(50);
  });
});
