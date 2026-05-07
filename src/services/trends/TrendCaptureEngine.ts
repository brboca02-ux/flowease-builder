import { supabase } from "@/integrations/supabase/client";
import { ContentProfile } from "@/lib/profile-utils";
import { buildGenerationContext, GenerationContext } from "@/lib/generation-context";
import { ValidationPipeline, ValidationResult } from "./ValidationPipeline";
import { TrendAuditService } from "./TrendAuditService";

export interface ValidatedRankedTrend extends RankedTrend {
  validation?: {
    classification: ValidationResult["classification"];
    matchScore: number;
    profileScore: number;
  };
}

 import { SemanticGovernance, CoverageReport } from "./SemanticGovernance";
 import { TrendDiagnosisService } from "./TrendDiagnosisService";
import { ExternalHypeManager } from "./adapters/ExternalHypeAdapter";

export type TrendSource = "trends" | "news" | "social" | "youtube" | "reddit" | "wikimedia" | "stack_exchange";

export interface RawTrend {
  termo: string;
  origem: TrendSource;
  volume?: number;
  data?: string;
  contexto?: string;
  url?: string;
  metadata?: any;
}

export interface RankedTrend {
  termo: string;
  score: number;
  fontes: string[];
  prioridade: "baixa" | "media" | "alta" | "urgente" | "critica";
  urgency: "baixa" | "media" | "alta" | "imediata" | "instantanea";
  urgencyScore?: number;
  impactLevel?: "operacional" | "estrategico" | "financeiro" | "reputacional";
  problem?: string;
  solution?: string;
  impact?: string;
  reason?: string;
  action?: string;
  actionPath?: string;
  matchScore?: number;
  matchLevel?: "low" | "medium" | "high";
  isGeneric?: boolean;
  semanticCoverage?: CoverageReport;
    matchedTerms?: string[];
    contextReliability?: "high" | "low";
    fingerprint?: string;
    relevance_score?: number;
    compatibility_score?: number;
    saturation_score?: number;
    dna_filter_status?: "approved" | "rejected" | "warning";
}

export class TrendCaptureEngine {
  private get relevantKeywords() {
    return SemanticGovernance.getAllKeywords();
  }

  public async fetchNews(keywords: string[]): Promise<RawTrend[]> {
    try {
      if (typeof window === 'undefined' && process.env.NODE_ENV === 'test') {
        return [{ termo: "Notícia Teste", origem: "news" as const, contexto: "Contexto news" }];
      }
      const { data: newsItems, error } = await supabase.functions.invoke("collect-viral-news", {
        body: { keywords: keywords.slice(0, 5) }
      });
      if (error || !newsItems) return [];
      return (newsItems as any[]).map((item: any) => ({
        termo: item.title,
        origem: "news" as const,
        data: item.publishedAt,
        contexto: item.summary,
        url: item.url
      }));
    } catch { return []; }
  }

  public async fetchSocialSignals(): Promise<RawTrend[]> {
    return [];
  }

  public async fetchGoogleTrends(): Promise<RawTrend[]> {
    return [];
  }

  private deduplicate(trends: RawTrend[]): Map<string, { trend: RawTrend, sources: Set<string> }> {
    const map = new Map<string, { trend: RawTrend, sources: Set<string> }>();
    trends.forEach(t => {
      const key = t.termo.toLowerCase().trim();
      if (map.has(key)) map.get(key)!.sources.add(t.origem);
      else map.set(key, { trend: t, sources: new Set([t.origem]) });
    });
    return map;
  }

    public async getRankedTrends(
      profile: ContentProfile | undefined, 
      executionId?: string,
      providedRawTrends?: RawTrend[],
      forceRefresh = false
    ): Promise<RankedTrend[]> {
    const ctx = buildGenerationContext(profile);
    const coverage = SemanticGovernance.calculateCoverage(ctx);

    // Get recent fingerprints to avoid duplication across executions
    const { data: recentLogs } = await supabase
      .from("trend_capture_logs")
      .select("fingerprint")
      .eq("accepted", true)
      .gt("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    
    const recentFingerprints = new Set(recentLogs?.map(l => l.fingerprint) || []);

    let allTrends: RawTrend[] = [];
    
    if (providedRawTrends && providedRawTrends.length > 0) {
      allTrends = providedRawTrends;
    } else {
      const baseKeywords = ctx.monitored_keywords.length > 0 
        ? ctx.monitored_keywords 
        : (ctx.keywords.length > 0 ? ctx.keywords : ["marketing digital", "presença digital"]);
      
      // Enrich keywords with specialized queries
      const allSearchTerms = Array.from(new Set([
        ...baseKeywords,
        ...ctx.diagnostic_queries.slice(0, 3),
        ...ctx.trend_queries.slice(0, 3)
      ]));

      const [news, social, gtrends, external] = await Promise.all([
        this.fetchNews(allSearchTerms),
        this.fetchSocialSignals(),
        this.fetchGoogleTrends(),
        profile ? ExternalHypeManager.fetchAll(profile, allSearchTerms, forceRefresh) : Promise.resolve([])
      ]);
      allTrends = [...news, ...social, ...gtrends, ...external];
    }
    
    const unique = this.deduplicate(allTrends);
    const ranked: ValidatedRankedTrend[] = [];
    const auditPromises: Promise<void>[] = [];

      // Use a more modern way to handle fingerprints for cross-environment stability
      const generateFingerprint = (trend: RawTrend) => {
        const payload = `${trend.termo}|${trend.origem}|${trend.url || ''}`;
        if (typeof btoa !== 'undefined') return btoa(payload);
        if (typeof Buffer !== 'undefined') return Buffer.from(payload).toString('base64');
        return payload; // Fallback
      };

      unique.forEach((data) => {
        const fingerprint = generateFingerprint(data.trend);

        if (recentFingerprints.has(fingerprint)) {
         // Skip or log as duplicate across executions
         return;
       }

       const validation = ValidationPipeline.validate(data.trend, ctx, ranked.map(r => r.termo));
      
       auditPromises.push(TrendAuditService.logSignal(data.trend, validation, profile?.user_id, executionId));

      if (!validation.isValid) return;

      const sources = Array.from(data.sources);
      const matchedTerms = validation.metadata.termsDetected;
      const isDeepExtract = data.trend.metadata?.is_deep_extract === true;
      
      const explanation = matchedTerms.length > 0 
        ? `Este sinal apareceu pois detectamos termos como "${matchedTerms.slice(0, 2).join(", ")}" que são relevantes para ${ctx.niche} (${ctx.niche_category}).`
        : (isDeepExtract ? "Diagnóstico extraído diretamente da URL informada." : data.trend.contexto || `Sinal de mercado relevante para ${ctx.niche_category}.`);

       const diagnosis = TrendDiagnosisService.generate(
         data.trend.termo, 
         data.trend.contexto || "",
         validation.semanticScore, 
         ctx, 
         sources, 
         coverage
       );
       
       // Explainability injection
       if (matchedTerms.length > 0) {
        diagnosis.reason = `Detectamos termos como "${matchedTerms.slice(0, 2).join(", ")}" que conectam este sinal ao seu nicho de ${ctx.niche} (${ctx.niche_category}).`;
       } else if (isDeepExtract) {
         diagnosis.reason = "Diagnóstico profundo extraído via IA da URL fornecida.";
       }

      ranked.push({
        termo: data.trend.termo,
        score: validation.score,
        fontes: sources,
        prioridade: validation.score >= 80 ? "urgente" : validation.score >= 50 ? "alta" : "media",
        urgency: validation.score >= 80 ? "imediata" : "media",
        ...diagnosis,
        matchScore: validation.semanticScore,
        matchLevel: validation.semanticScore > 80 ? "high" : validation.semanticScore > 40 ? "medium" : "low",
        isGeneric: validation.classification !== "personalizado",
        semanticCoverage: coverage,
         fingerprint,
         matchedTerms,
         contextReliability: validation.metadata.confidenceScore > 0.7 ? "high" : "low",
         relevance_score: validation.relevance_score,
         compatibility_score: validation.compatibility_score,
         saturation_score: validation.saturation_score,
         dna_filter_status: validation.dna_filter_status,
        actionPath: data.trend.url ? `/agenda/acelera-ia?tab=drafts&url=${encodeURIComponent(data.trend.url)}` : diagnosis.actionPath,
        validation: {
          classification: validation.classification,
          matchScore: validation.semanticScore,
          profileScore: validation.profileMatchScore
        }
      });
    });

    Promise.all(auditPromises).catch(console.error);

    return ranked
      .filter(r => !profile?.is_adapted || r.score > 15)
       .sort((a, b) => b.score - a.score)
       .slice(0, 32); // Slightly more signals for richer feeds
  }

}

export const trendCaptureEngine = new TrendCaptureEngine();
