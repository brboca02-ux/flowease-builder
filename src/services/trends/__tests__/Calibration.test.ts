import { describe, it, expect, vi } from "vitest";
import { TrendCaptureEngine, RawTrend } from "../TrendCaptureEngine";
import { GenerationContext } from "@/lib/generation-context";

describe("TrendCaptureEngine - Marketing Niche Calibration", () => {
  const marketingProfile: Partial<GenerationContext> = {
    niche: "Marketing e Presença Digital",
    core_offer: "Consultoria de Autoridade Digital",
    monitored_keywords: ["presença digital", "seo local"],
    service_topics: ["Google Meu Negócio", "Site Profissional"],
    excluded_keywords: ["serasa", "score de crédito"],
    diagnostic_queries: ["site lento prejudica conversão"],
    is_adapted: true
  };

  const engine = new TrendCaptureEngine();

  it("should block trends with excluded keywords", async () => {
    const rawTrends: RawTrend[] = [
      { termo: "Como limpar nome no Serasa", origem: "news", contexto: "Dicas de crédito" },
      { termo: "Tendências SEO 2024", origem: "news", contexto: "SEO e presença digital" }
    ];

    const ranked = await engine.getRankedTrends(marketingProfile as any, "test-exec", rawTrends);
    
    expect(ranked.length).toBe(1);
    expect(ranked[0].termo).toBe("Tendências SEO 2024");
    expect(ranked.find(r => r.termo.includes("Serasa"))).toBeUndefined();
  });

  it("should boost trends matching service topics and diagnostic queries", async () => {
    const rawTrends: RawTrend[] = [
      { termo: "Google Meu Negócio mudanças", origem: "news", contexto: "Novidades no perfil de empresa" },
      { termo: "Site lento e SEO", origem: "news", contexto: "Impacto da velocidade na conversão" },
      { termo: "Culinária tailandesa", origem: "news", contexto: "Receitas novas" }
    ];

    const ranked = await engine.getRankedTrends(marketingProfile as any, "test-exec", rawTrends);
    
    expect(ranked[0].termo).toContain("Google Meu Negócio"); // Highest score due to service_topic match
    expect(ranked.find(r => r.termo === "Culinária tailandesa")).toBeUndefined(); // Filtered out (irrelevant)
  });
});