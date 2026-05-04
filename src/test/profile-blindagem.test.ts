import { describe, it, expect, vi, beforeEach } from "vitest";
import { supabase } from "@/integrations/supabase/client";
import { calculateCompleteness, isUserFullyValidated } from "@/lib/profile-utils";

// Mock do Supabase Client
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: vi.fn()
  }
}));

describe("Blindagem de Perfil - Lógica de Completude e RPC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calculateCompleteness: não deve pontuar campos críticos se não estiverem confirmados", () => {
    const profile = {
      company_name: "Empresa Teste", // Preenchido
      niche: "Marketing",           // Preenchido
      confirmed_fields: [] as string[] // Nada confirmado
    };

    const result = calculateCompleteness(profile as any);
    expect(result.completeness).toBe(0);
    expect(result.isAdapted).toBe(false);
    expect(result.pendingFields).toContain("company_name");
  });

  it("calculateCompleteness: deve pontuar apenas campos preenchidos E confirmados", () => {
    const profile = {
      company_name: "Empresa Teste",
      niche: "Marketing",
      confirmed_fields: ["company_name"]
    };

    const result = calculateCompleteness(profile as any);
    expect(result.completeness).toBe(10); // Apenas company_name
    expect(result.pendingFields).toContain("niche");
  });

  it("isUserFullyValidated: deve exigir 95% de completude e isAdapted", () => {
    const profile = {
      company_name: "E", niche: "N", core_offer: "O", short_description: "D",
      site_url: "S", primary_cta: "C", voice_tone: "V", services_list: ["S1"],
      monitored_keywords: ["K1"],
      confirmed_fields: ["company_name", "niche", "core_offer", "short_description", "site_url", "primary_cta", "voice_tone", "services_list", "monitored_keywords"],
      target_audience: "A", signature_phrases: ["P1"], main_goal: "G"
      // brand_palette está faltando (30 - 7.5 = 22.5 pontos de "outros")
      // Total: 90 (críticos) + 22.5 = 112.5? Não, a escala é 100.
    };

    // Ajustando para bater 95% exato ou mais
    // Críticos confirmados: 9 * 10 = 90
    // Outros preenchidos: target_audience (7.5), signature_phrases (7.5), main_goal (7.5) = 22.5
    // Total = 112.5 -> Clamped to 100

    const result = isUserFullyValidated(profile as any);
    expect(result).toBe(true);
  });

  it("isUserFullyValidated: deve falhar se faltar campo crítico mesmo com completude alta", () => {
    const profile = {
      company_name: "E", niche: "N", core_offer: "O", short_description: "D",
      site_url: "S", primary_cta: "C", voice_tone: "V", services_list: ["S1"],
      // monitored_keywords FALTANDO
      confirmed_fields: ["company_name", "niche", "core_offer", "short_description", "site_url", "primary_cta", "voice_tone", "services_list"],
      target_audience: "A", signature_phrases: ["P1"], main_goal: "G", brand_palette: { primary: "#000" }
    };

    const result = isUserFullyValidated(profile as any);
    expect(result).toBe(false); // Faltou um campo crítico (monitored_keywords)
  });
});
