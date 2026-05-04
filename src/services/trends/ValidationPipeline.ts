import { RawTrend, RankedTrend } from "./TrendCaptureEngine";
import { GenerationContext } from "@/lib/generation-context";
import { SemanticGovernance } from "./SemanticGovernance";

export interface ValidationResult {
  isValid: boolean;
  score: number;
  semanticScore: number;
  profileMatchScore: number;
  classification: "personalizado" | "mercado" | "fraco" | "bloqueado";
  reasons: string[];
  isDuplicate: boolean;
  metadata: {
    origin: string;
    termsDetected: string[];
    fallbackApplied: boolean;
    confidenceScore: number;
  };
}

export class ValidationPipeline {
  private static SOURCE_CONFIDENCE: Record<string, number> = {
    google_trends: 0.9,
    news: 0.8,
    youtube: 0.85,
    reddit: 0.7,
    wikimedia: 0.6,
    stack_exchange: 0.75,
    trends: 0.9
  };

  private static levenshteinDistance(s1: string, s2: string): number {
    const len1 = s1.length;
    const len2 = s2.length;
    const matrix = Array.from({ length: len1 + 1 }, () => new Array(len2 + 1).fill(0));
    for (let i = 0; i <= len1; i++) matrix[i][0] = i;
    for (let j = 0; j <= len2; j++) matrix[0][j] = j;
    for (let i = 1; i <= len1; i++) {
      for (let j = 1; j <= len2; j++) {
        const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
      }
    }
    return matrix[len1][len2];
  }

  private static isSemanticDuplicate(t1: string, t2: string): boolean {
    const s1 = t1.toLowerCase().trim();
    const s2 = t2.toLowerCase().trim();
    if (s1 === s2) return true;
    if (s1.includes(s2) || s2.includes(s1)) return true;
    const maxLen = Math.max(s1.length, s2.length);
    if (maxLen < 5) return false;
    const dist = this.levenshteinDistance(s1, s2);
    const similarity = 1 - dist / maxLen;
    return similarity > 0.8;
  }

  public static validate(trend: RawTrend, ctx: GenerationContext, existingTrends: string[] = []): ValidationResult {
    const textToMatch = (trend.termo + " " + (trend.contexto || "")).toLowerCase();
    const reasons: string[] = [];

     // 0. EXPLICIT BLOCKLIST PROTECTION - Enhanced Anti-Contamination
     const globalExcluded = [
       "serasa", "spc", "score de crédito", "nome limpo", 
       "recuperação de crédito", "renegociação de dívida", "quitação de dívida",
       "reabilitação de crédito", "sisbajud", "malha fina", "penhora", 
       "bloqueio judicial", "execução fiscal", "holding familiar", "direito bancário",
       "limpar nome", "score baixo", "dívida bancária", "negativado"
     ];
     const userExclusions = ctx.excluded_keywords || [];
    const allExclusions = Array.from(new Set([...globalExcluded, ...userExclusions]));
    
    const isBlocked = allExclusions.some(term => textToMatch.includes(term.toLowerCase()));
    if (isBlocked) {
       return {
         isValid: false,
         score: 0,
         semanticScore: 0,
         profileMatchScore: 0,
         classification: "bloqueado",
         reasons: ["Sinal bloqueado por filtro de exclusão (proteção de nicho)"],
         isDuplicate: false,
         metadata: {
           origin: trend.origem,
           termsDetected: [],
           fallbackApplied: false,
           confidenceScore: 0
         }
       };
    }

    const termsDetected = SemanticGovernance.getExplainability(textToMatch, ctx);
    
    // 1. Semantic Deduplication Check
    const isDuplicate = existingTrends.some(t => this.isSemanticDuplicate(t, trend.termo));
    
    // 2. Semantic Score Calculation
     let semanticScore = termsDetected.length * 35; 
     
     // Bonus for monitored keywords
     const monitoredMatches = ctx.monitored_keywords.filter(kw => textToMatch.includes(kw.toLowerCase()));
     semanticScore += monitoredMatches.length * 25;
     
     // Bonus for service topics
     const serviceMatches = ctx.service_topics.filter(topic => textToMatch.includes(topic.toLowerCase()));
     semanticScore += serviceMatches.length * 15;

     if (ctx.niche && textToMatch.includes(ctx.niche.toLowerCase())) semanticScore += 50;
     if (ctx.core_offer && textToMatch.includes(ctx.core_offer.toLowerCase())) semanticScore += 25;
     
     // Boost for diagnostic queries
     if (ctx.diagnostic_queries.some(q => textToMatch.includes(q.toLowerCase()))) semanticScore += 30;
     
     semanticScore = Math.min(100, semanticScore);

    // 3. Profile Match Score
    let profileMatchScore = 0;
    if (ctx.is_adapted) {
      if (ctx.target_audience && textToMatch.includes(ctx.target_audience.toLowerCase())) profileMatchScore += 40;
      if (ctx.communication_tone && textToMatch.includes(ctx.communication_tone.toLowerCase())) profileMatchScore += 40;
      if (ctx.keywords.some(kw => textToMatch.includes(kw.toLowerCase()))) profileMatchScore += 20;
    }

    // 4. Source Confidence
    const confidence = this.SOURCE_CONFIDENCE[trend.origem] || 0.5;

    // 5. Global Urgency Protection
    const globalUrgencyKeywords = ["lei", "regr", "norma", "crise", "queda", "alerta", "urgente", "golpe", "fraude", "mudança"];
    const hasGlobalUrgency = globalUrgencyKeywords.some(kw => textToMatch.includes(kw));
    
     // Final Score Logic - Dynamic balancing
     let finalScore = (semanticScore * 0.6) + (profileMatchScore * 0.4) + (confidence * 15);
     
     if (hasGlobalUrgency) {
       finalScore += 25;
       // Protection for local/specific niches
       if (ctx.keywords.some(kw => textToMatch.includes(kw.toLowerCase()))) {
         finalScore += 15;
       }
     }
     
     if (isDuplicate) finalScore -= 150;
 
     // Threshold Adjustment - Adaptive based on niche complexity
     let threshold = ctx.is_adapted ? 40 : 25;
     
     // If we detect strong niche keywords, we can be more lenient on overall semantic score
     if (termsDetected.length >= 2) threshold -= 10;
     if (hasGlobalUrgency) threshold = Math.max(15, threshold - 20);

    // Classification
    let classification: ValidationResult["classification"] = "fraco";
    if (finalScore >= 75) classification = "personalizado";
    else if (finalScore >= 45 || (hasGlobalUrgency && finalScore >= 20)) classification = "mercado";
    
    const isValid = finalScore >= threshold && !isDuplicate;
    if (!isValid && !isDuplicate) classification = "bloqueado";

    return {
      isValid,
      score: Math.max(0, Math.min(100, finalScore)),
      semanticScore,
      profileMatchScore,
      classification,
      reasons,
      isDuplicate,
      metadata: {
        origin: trend.origem,
        termsDetected,
        fallbackApplied: !ctx.is_adapted,
        confidenceScore: confidence
      }
    };
  }
}
