   import { ContentProfile } from "@/lib/agenda-api";
  import { buildGenerationContext, GenerationContext } from "@/lib/generation-context";
  import { SemanticGovernance, CoverageReport } from "../trends/SemanticGovernance";
  import { TrendDiagnosisService } from "../trends/TrendDiagnosisService";
   import { EditorialDNA, DEFAULT_DNA } from "@/lib/objective-engine";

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
    relevance_score?: number;
    compatibility_score?: number;
    saturation_score?: number;
    dna_filter_status?: "approved" | "rejected" | "warning";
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
         const dna = (profile?.editorial_dna as unknown as EditorialDNA) || DEFAULT_DNA;
 
         // 1. Relevance Score (Niche + Terms)
         const relevanceScore = Math.min(100, (matchScore * 1.2));
 
         // 2. Compatibility Score (DNA alignment)
         const compatibilityScore = this.calculateCompatibilityScore(fullText, dna, ctx);
 
         // 3. Saturation Score (Simulated based on common terms)
         const saturationScore = this.calculateSaturationScore(fullText);
 
         // Strategic DNA Filter
         let dnaFilterStatus: "approved" | "rejected" | "warning" = "approved";
         if (compatibilityScore < 30 || relevanceScore < 20) {
           dnaFilterStatus = "rejected";
           finalScore = 0; // Filter out incompatible trends
         } else if (compatibilityScore < 60) {
           dnaFilterStatus = "warning";
           finalScore *= 0.7; // Penalize
         }
 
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
          contextReliability: coverage.status === "strong" ? "high" : "low",
          relevance_score: relevanceScore,
          compatibility_score: compatibilityScore,
          saturation_score: saturationScore,
          dna_filter_status: dnaFilterStatus
      };
   private calculateCompatibilityScore(text: string, dna: EditorialDNA, ctx: GenerationContext): number {
     let score = 50; // Base score
     const lowerText = text.toLowerCase();
 
     // Check style keywords
     const matchedKeywords = dna.style_keywords.filter(kw => lowerText.includes(kw.toLowerCase()));
     score += matchedKeywords.length * 10;
 
     // Check vocabulary expansion
     const matchedVocab = dna.vocabulary_expansion.filter(kw => lowerText.includes(kw.toLowerCase()));
     score += matchedVocab.length * 15;
 
     // Check objective alignment (simplified)
     if (dna.dominant_objective === "authority" && (lowerText.includes("mercado") || lowerText.includes("decisao"))) score += 10;
     if (dna.dominant_objective === "polemic" && (lowerText.includes("polemica") || lowerText.includes("verdade"))) score += 15;
 
     return Math.max(0, Math.min(100, score));
   }
 
   private calculateSaturationScore(text: string): number {
     const saturatedTerms = ["promoção", "oferta irresistível", "ganhe dinheiro", "clique aqui", "imperdível"];
     const lowerText = text.toLowerCase();
     let score = 10; // Low base saturation
 
     saturatedTerms.forEach(term => {
       if (lowerText.includes(term)) score += 20;
     });
 
     return Math.min(100, score);
   }
 
      return item;
    });

    return analyzed.filter(item => item.viralScore >= 40).sort((a, b) => b.viralScore - a.viralScore).slice(0, 10);
  }

}

export const viralNewsDetector = new ViralNewsDetector();
