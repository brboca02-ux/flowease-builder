import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ProfileStatusCard } from "../ProfileStatusCard";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// Mocks
vi.mock("@/lib/auth", () => ({
  useAuth: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(),
        })),
      })),
    })),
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

describe("ProfileStatusCard Integration Tests", () => {
  const mockUser = { id: "test-user-id" };

  beforeEach(() => {
    vi.clearAllMocks();
    (useAuth as any).mockReturnValue({
      user: mockUser,
      bootstrapStage: "ready",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders 'Bootstrap' badge and 0% completeness when profile is just created (initial bootstrap state)", async () => {
    // Simulando perfil recém-criado pelo bootstrap
    const mockProfile = {
      user_id: mockUser.id,
      company_name: "Meu Negócio",
      profile_completeness: 0,
      pending_fields: ["company_name", "niche", "core_offer", "short_description", "site_url", "primary_cta", "communication_tone"],
      confirmed_fields: [],
      profile_status: "pending_review",
      profile_source: "bootstrap",
      is_adapted: false,
    };

    (supabase.from as any).mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: mockProfile, error: null }),
        })),
      })),
    });

    renderWithClient(<ProfileStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("Status do Perfil")).toBeInTheDocument();
    });

    // Deve mostrar "Bootstrap" e "0%"
    expect(screen.getByText("Bootstrap")).toBeInTheDocument();
    expect(screen.getByText("0%")).toBeInTheDocument();
    
    // NÃO deve mostrar "Adaptado"
    expect(screen.queryByText("Adaptado")).not.toBeInTheDocument();
    
    // Deve mostrar campos críticos como pendentes
    expect(screen.getByText("Nicho")).toBeInTheDocument();
    expect(screen.getByText("Oferta principal")).toBeInTheDocument();
  });

  it("renders 'Adaptado' and high completeness ONLY when critical fields are confirmed", async () => {
    // Simulando perfil totalmente validado e adaptado
    const mockProfile = {
      user_id: mockUser.id,
      company_name: "Empresa Teste",
      niche: "Direito Bancário",
      core_offer: "Revisional de Juros",
      short_description: "Especialista em contratos",
      site_url: "https://teste.com",
      primary_cta: "Fale Conosco",
      communication_tone: "Profissional",
      profile_completeness: 100,
      confirmed_fields: ["company_name", "niche", "core_offer", "short_description", "site_url", "primary_cta", "communication_tone", "target_audience", "main_goal"],
      profile_status: "active",
      profile_source: "user_input",
      is_adapted: true,
      target_audience: "Pessoas endividadas",
      main_goal: "Escalar vendas",
    };

    (supabase.from as any).mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: mockProfile, error: null }),
        })),
      })),
    });

    renderWithClient(<ProfileStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("Adaptado")).toBeInTheDocument();
    });

    // Deve mostrar 100% de completude
    expect(screen.getByText("100%")).toBeInTheDocument();
    
    // NÃO deve mostrar "Bootstrap" ou "Pendente"
    expect(screen.queryByText("Bootstrap")).not.toBeInTheDocument();
    expect(screen.queryByText("Pendente")).not.toBeInTheDocument();
    
    // Deve mostrar mensagem de perfil blindado
    expect(screen.getByText(/Perfil Blindado/i)).toBeInTheDocument();
  });

  it("prevents displaying 'Adaptado' if critical fields are filled but NOT confirmed (semantic safety check)", async () => {
    // Simulando cenário de erro reportado: campos preenchidos mas SEM confirmação
    const mockProfile = {
      user_id: mockUser.id,
      company_name: "Empresa Fantasma",
      niche: "Nicho Inexistente",
      core_offer: "Oferta Vazia",
      profile_completeness: 0, // Devido à nova regra no src/lib/profile-utils.ts
      confirmed_fields: [], // Nenhum confirmado
      profile_status: "pending_review",
      profile_source: "bootstrap",
      is_adapted: false,
    };

    (supabase.from as any).mockReturnValue({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: mockProfile, error: null }),
        })),
      })),
    });

    renderWithClient(<ProfileStatusCard />);

    await waitFor(() => {
      expect(screen.getByText("Status do Perfil")).toBeInTheDocument();
    });

    // CRÍTICO: Mesmo com valores preenchidos, como não estão confirmados,
    // o badge deve ser "Bootstrap" ou "Pendente", e NÃO "Adaptado".
    expect(screen.queryByText("Adaptado")).not.toBeInTheDocument();
    expect(screen.getByText("Bootstrap")).toBeInTheDocument();
    
    // A completude deve ser baixa ou zero (dependendo da implementação exata de calculateCompleteness)
    // mas garantidamente não deve ser 100% nem habilitar o estado adaptado.
    const completenessElement = screen.getByText(/%/);
    const completenessValue = parseInt(completenessElement.textContent || "0");
    expect(completenessValue).toBeLessThan(70);
  });
});