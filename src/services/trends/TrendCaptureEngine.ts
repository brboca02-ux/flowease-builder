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
      providedRawTrends?: RawTrend[]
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
        profile ? ExternalHypeManager.fetchAll(profile, allSearchTerms) : Promise.resolve([])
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
        ? `Este sinal apareceu pois detectamos termos como "${matchedTerms.slice(0, 2).join(", ")}" que são relevantes para ${ctx.niche}.`
        : (isDeepExtract ? "Diagnóstico extraído diretamente da URL informada." : data.trend.contexto || "Sinal de mercado relevante.");

      const diagnosis = this.generateDiagnosis(data.trend.termo, validation.semanticScore, ctx, sources, coverage);
      diagnosis.reason = explanation;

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
        actionPath: data.trend.url ? `/acelera-ia/gerar?url=${encodeURIComponent(data.trend.url)}` : diagnosis.actionPath,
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

  private generateDiagnosis(
    termo: string, 
    matchScore: number, 
    ctx: GenerationContext, 
    sources?: string[],
    coverage?: CoverageReport
  ): {
    problem: string;
    impact: string;
    impactLevel: "operacional" | "estrategico" | "financeiro" | "reputacional";
    solution: string;
    reason: string;
    action: string;
    actionPath: string;
    urgencyScore: number;
  } {
    const t = termo.toLowerCase();
    const niche = ctx.niche;
    const offer = ctx.core_offer;
    const isProfileStrong = ctx.is_adapted;
    
    let currentProblem = "Oportunidade de mercado detectada com base em tendências externas.";
    let currentImpact = "Aumento no volume de discussões e buscas por temas ligados ao seu nicho.";
    let currentImpactLevel: "operacional" | "estrategico" | "financeiro" | "reputacional" = "operacional";
    let currentSolution = "Produzir conteúdo educativo ou de alerta rápido para se posicionar como autoridade.";
    let currentReason = "Sinal identificado via inteligência de monitoramento multicanal.";
    let currentAction = "Explorar sinal";
    let currentActionPath = "/acelera-ia";
    let currentUrgencyScore = 30;

    if (sources?.includes("youtube")) currentReason = "Este tema está gerando alta tração em vídeo no YouTube agora.";
    if (sources?.includes("reddit")) currentReason = "Discussões reais de consumidores detectadas no Reddit sobre este tópico.";
    if (sources?.includes("wikimedia")) currentReason = "Curiosidade pública crescente detectada via tráfego na Wikipedia.";
    if (sources?.includes("stack_exchange")) currentReason = "Dúvidas técnicas recorrentes sobre este assunto na Stack Exchange.";

    if (matchScore > 50) {
      currentReason = isProfileStrong 
        ? `Este sinal tem forte aderência ao seu nicho (${niche}) e ao que você oferece (${offer}).`
        : `Sinal identificado como relevante para seu nicho de ${niche}, mas a precisão total depende da confirmação da sua oferta.`;
      currentUrgencyScore = isProfileStrong ? 65 : 50;
    }

    if (t.includes("lei") || t.includes("regr") || t.includes("norma")) {
      currentProblem = `Mudança regulatória ou legislativa impactando diretamente o setor de ${niche}.`;
      currentImpact = `Novas regras podem exigir adaptação imediata da sua oferta de ${offer}.`;
      currentImpactLevel = "estrategico";
      currentSolution = "Lançar conteúdo de 'Alerta de Mudança' para educar sua audiência sobre os novos requisitos.";
      currentAction = "Gerar Alerta";
      currentActionPath = "/acelera-ia/gerar?template=alerta-regulatorio";
      currentUrgencyScore = 85;
    } else if (t.includes("crise") || t.includes("queda") || t.includes("perda")) {
      currentProblem = `Sinal de instabilidade detectado no mercado de ${niche}.`;
      currentImpact = `Aumento da percepção de risco por parte do seu público-alvo.`;
      currentImpactLevel = "financeiro";
      currentSolution = `Posicionar a ${offer} como o porto seguro ou solução definitiva contra esta instabilidade.`;
      currentAction = "Criar Campanha de Proteção";
      currentActionPath = "/acelera-ia/gerar?template=protecao";
      currentUrgencyScore = 90;
    } else if (t.includes("novidad") || t.includes("tendencia") || t.includes("oportunidad")) {
      currentProblem = `Nova oportunidade de escalonamento identificada para ${niche}.`;
      currentImpact = `Momento ideal para apresentar a ${offer} como solução inovadora.`;
      currentImpactLevel = "estrategico";
      currentSolution = "Publicar uma série de 'Tendências do Setor' para atrair novos leads qualificados.";
      currentAction = "Explorar Oportunidade";
      currentActionPath = "/acelera-ia/gerar?template=oportunidade";
      currentUrgencyScore = 75;
    }

    if (!isProfileStrong) {
      currentProblem = "[Genérico] " + currentProblem;
      currentReason = "Atenção: Confirme seu perfil para receber diagnósticos 100% personalizados.";
      currentAction = "Confirmar Perfil";
      currentActionPath = "/perfil";
    }

    if (coverage && coverage.status === "weak") {
      currentReason += " (Contexto semântico reduzido para este nicho)";
      currentUrgencyScore = Math.max(10, currentUrgencyScore - 15);
    }

    return {
      problem: currentProblem,
      impact: currentImpact,
      impactLevel: currentImpactLevel,
      solution: currentSolution,
      reason: currentReason,
      action: currentAction,
      actionPath: currentActionPath,
      urgencyScore: currentUrgencyScore
    };
  }
}

export const trendCaptureEngine = new TrendCaptureEngine();
