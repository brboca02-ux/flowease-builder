  import { ContentProfile } from "@/lib/profile-utils";
  import { buildGenerationContext, GenerationContext } from "@/lib/generation-context";
 import { SemanticGovernance, CoverageReport } from "../trends/SemanticGovernance";

export interface RawNews {
  id: string;
  title: string;
  summary?: string;
  url: string;
  source: string;
  publishedAt?: string;
  tags?: string[];
}

export interface ViralAnalysis {
  id: string;
  title: string;
  url: string;
  source: string;
  viralScore: number;
  viralLevel: "baixo" | "medio" | "alto" | "explosivo";
   urgency: "baixa" | "media" | "alta" | "imediata" | "instantanea";
   urgencyScore?: number;
   impactLevel?: "operacional" | "estrategico" | "financeiro" | "reputacional";
  reasons: string[];
  recommendedFormat: "reels" | "carrossel" | "story" | "post_estatico";
  contentAngle: string;
  hookSuggestions: string[];
  saturated: boolean;
  saturationReason?: string;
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
}

 export class ViralNewsDetector {
   private get urgencyKeywords() { return ["hoje", "urgente", "bloqueio", "alerta", "decisao", "justica", "stj", "stf", "receita", "federal"]; }
   private get painKeywords() { return SemanticGovernance.getAllKeywords(); }

  public calculateViralScore(news: RawNews): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];
    const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
    
     if (this.painKeywords.some(kw => fullText.includes(kw))) { score += 35; reasons.push("Dor direta do consumidor"); }
     if (this.urgencyKeywords.some(kw => fullText.includes(kw))) { score += 25; reasons.push("Gatilho de urgência detectado"); }
    
    if (news.publishedAt) {
      const hours = (Date.now() - new Date(news.publishedAt).getTime()) / (1000 * 3600);
      if (hours < 12) { score += 30; reasons.push("Notícia de última hora (<12h)"); }
      else if (hours < 24) { score += 15; reasons.push("Notícia ultra-recente (<24h)"); }
    }
    
    return { score: Math.min(100, score), reasons };
  }

  public recommendFormat(news: RawNews, viralScore: number): "reels" | "carrossel" | "story" | "post_estatico" {
    if (viralScore >= 85) return "reels";
    if (viralScore >= 65) return "carrossel";
    return "post_estatico";
  }

    public rankViralNews(newsList: RawNews[], profile: ContentProfile | undefined): ViralAnalysis[] {
      const ctx = buildGenerationContext(profile);
      const coverage = SemanticGovernance.calculateCoverage(ctx);
      
      const userExclusions = ctx.excluded_keywords || [];
       const globalExcluded = [
         "serasa", "spc", "score de crédito", "nome limpo", 
         "recuperação de crédito", "renegociação de dívida", "quitação de dívida", 
         "reabilitação de crédito", "sisbajud", "bloqueio judicial", "penhora", 
         "malha fina", "receita federal", "holding familiar", "direito bancário", 
         "superendividamento", "negativação", "cobrança judicial", "juros abusivos", 
         "execução fiscal", "limpar nome", "score baixo", "dívida bancária"
       ];
      const allExclusions = Array.from(new Set([...globalExcluded, ...userExclusions]));
     
     const analyzed = newsList.map(news => {
      const { score, reasons } = this.calculateViralScore(news);
      let finalScore = score;
      
      let matchScore = 0;
      const fullText = (news.title + " " + (news.summary || "")).toLowerCase();
      
      // Block contamination
      const isBlocked = allExclusions.some(term => fullText.includes(term.toLowerCase()));
      if (isBlocked && (ctx.niche.includes("marketing") || ctx.niche.includes("presença digital"))) {
        finalScore = -100;
      }
      
       if (profile) {
          const niche = (profile.niche || "").toLowerCase();
          const offer = (profile.core_offer || "").toLowerCase();
          const tone = (profile.communication_tone || "").toLowerCase();
          const isNicheConfirmed = profile.confirmed_fields?.includes('niche');
          const isOfferConfirmed = profile.confirmed_fields?.includes('core_offer');
          
          if (niche && fullText.includes(niche)) matchScore += isNicheConfirmed ? 60 : 30;
          if (offer && fullText.includes(offer)) matchScore += isOfferConfirmed ? 30 : 15;
          if (tone && fullText.includes(tone)) matchScore += 5;
          
          if (isNicheConfirmed) matchScore += 10;
          
          const monitoredMatches = ctx.monitored_keywords.filter(kw => fullText.includes(kw.toLowerCase()));
          matchScore += monitoredMatches.length * 25;

          // Penalize news outside niche for confirmed profiles, unless it has high urgency/pain markers
          const hasUrgency = this.urgencyKeywords.some(kw => fullText.includes(kw));
          if (profile.is_adapted && matchScore < 25 && !hasUrgency) {
            finalScore -= 120; // Force non-relevant news to bottom
          }
        }
      
       finalScore = Math.max(0, Math.min(100, finalScore + (matchScore * 0.6)));
       const viralLevel = finalScore >= 90 ? "explosivo" : finalScore >= 70 ? "alto" : "medio" as any;
       const urgency = finalScore >= 85 ? "instantanea" : finalScore >= 70 ? "imediata" : finalScore >= 50 ? "alta" : "media";
       
        const matchedTerms = SemanticGovernance.getExplainability(fullText, ctx);
       const { TrendDiagnosisService } = TrendDiagnosisService; // TS trick or import
       
       const diagnosis = TrendDiagnosisService.generate(
         news.title,
         news.summary || "",
         matchScore,
         ctx,
         [news.source],
         coverage
       );
 
       // Explainability injection
       if (matchedTerms.length > 0) {
         diagnosis.reason = `Detectamos termos como "${matchedTerms.slice(0, 2).join(", ")}" que conectam esta notícia ao seu nicho (${ctx.niche}).`;
       }

      const item: ViralAnalysis = {
        id: news.id,
        title: news.title,
        url: news.url,
        source: news.source,
        viralScore: finalScore,
        viralLevel,
        urgency,
        reasons,
        recommendedFormat: this.recommendFormat(news, finalScore),
        contentAngle: "Como este evento impacta seu bolso?",
        hookSuggestions: ["Atenção a esta mudança!", "O que os bancos não querem que você saiba."],
        saturated: false,
         ...diagnosis,
         matchScore,
         matchLevel: (matchScore > 80 ? "high" : matchScore > 40 ? "medium" : "low") as any,
         isGeneric: !profile || !profile.is_adapted || matchScore < 45,
         semanticCoverage: coverage,
         matchedTerms,
         contextReliability: coverage.status === "strong" ? "high" : "low"
      };
      return item;
    });

    return analyzed.filter(item => item.viralScore >= 40).sort((a, b) => b.viralScore - a.viralScore).slice(0, 10);
  }

}

export const viralNewsDetector = new ViralNewsDetector();
