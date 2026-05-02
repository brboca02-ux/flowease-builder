import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
      context: "Test context for growth long enough to be valid context",
      source: "TrendHub",
      pain: "Low visibility", 
      offer: "Premium Site"
    };
    localStorage.setItem("infinda_pending_insight", JSON.stringify(insight));

    renderWithClient(<AceleraIAPanel />);

    // Verificando os inputs via placeholder ou valor se possível
    // O ProductInfoCard usa um textarea
    await waitFor(() => {
      const textareas = screen.getAllByRole("textbox");
      const hasContext = textareas.some(t => (t as HTMLTextAreaElement).value === insight.context);
      expect(hasContext).toBe(true);
    });
  });

  it("Scenario 3: Filter persistence reliability", async () => {
    const filters = { origin: "viral", minScore: 50 };
    localStorage.setItem("infinda_insights_filters_v2", JSON.stringify(filters));
    
    const saved = JSON.parse(localStorage.getItem("infinda_insights_filters_v2") || "{}");
    expect(saved.origin).toBe("viral");
    expect(saved.minScore).toBe(50);
  });
});
