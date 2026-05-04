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
     if (maxLen < 10) return false;
     const dist = this.levenshteinDistance(s1, s2);
     const similarity = 1 - dist / maxLen;
     return similarity > 0.8;
   }
 
   public static validate(trend: RawTrend, ctx: GenerationContext, existingTrends: string[] = []): ValidationResult {
     const textToMatch = (trend.termo + " " + (trend.contexto || "")).toLowerCase();
     const reasons: string[] = [];
     const termsDetected = SemanticGovernance.getExplainability(textToMatch, ctx);
     
     // 1. Semantic Deduplication Check
     const isDuplicate = existingTrends.some(t => this.isSemanticDuplicate(t, trend.termo));
     
     // 2. Semantic Score Calculation
     let semanticScore = termsDetected.length * 25; // Increased weight for matched terms
     if (ctx.niche && textToMatch.includes(ctx.niche.toLowerCase())) semanticScore += 30;
     if (ctx.core_offer && textToMatch.includes(ctx.core_offer.toLowerCase())) semanticScore += 20;
     semanticScore = Math.min(100, semanticScore);
 
     // 3. Profile Match Score (Stronger alignment for adapted profiles)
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
     
     // Final Score Logic (Calibrated Weights)
     let finalScore = (semanticScore * 0.5) + (profileMatchScore * 0.3) + (confidence * 20);
     if (hasGlobalUrgency) finalScore += 20;
     if (isDuplicate) finalScore -= 100;
 
     // Threshold Adjustment for different states
     let threshold = ctx.is_adapted ? 35 : 20; // Stricter for adapted profiles to ensure quality
     if (hasGlobalUrgency) threshold = Math.max(10, threshold - 15); // Lower threshold for global alerts
 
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
     const reasons: string[] = [];
     const termsDetected = SemanticGovernance.getExplainability(textToMatch, ctx);
     
     // 1. Deduplication Check
     const isDuplicate = existingTrends.some(t => t.toLowerCase() === trend.termo.toLowerCase().trim());
     
     // 2. Semantic Score Calculation
     let semanticScore = termsDetected.length * 20;
     if (ctx.niche && textToMatch.includes(ctx.niche.toLowerCase())) semanticScore += 30;
     if (ctx.core_offer && textToMatch.includes(ctx.core_offer.toLowerCase())) semanticScore += 20;
     semanticScore = Math.min(100, semanticScore);

     // 3. Profile Match Score
     let profileMatchScore = 0;
     if (ctx.is_adapted) {
       if (ctx.target_audience && textToMatch.includes(ctx.target_audience.toLowerCase())) profileMatchScore += 50;
       if (ctx.communication_tone && textToMatch.includes(ctx.communication_tone.toLowerCase())) profileMatchScore += 50;
     }

     // 4. Source Confidence
     const confidence = this.SOURCE_CONFIDENCE[trend.origem] || 0.5;

     // 5. Global Urgency Protection (Don't block global alerts easily)
     const globalUrgencyKeywords = ["lei", "regr", "norma", "crise", "queda", "alerta", "urgente", "golpe", "fraude"];
     const hasGlobalUrgency = globalUrgencyKeywords.some(kw => textToMatch.includes(kw));
     
     // Final Score Logic
     let finalScore = (semanticScore * 0.6) + (profileMatchScore * 0.2) + (confidence * 20);
     if (hasGlobalUrgency) finalScore += 15;
     if (isDuplicate) finalScore -= 100;

     // Classification
     let classification: ValidationResult["classification"] = "fraco";
     if (finalScore >= 70) classification = "personalizado";
     else if (finalScore >= 40 || hasGlobalUrgency) classification = "mercado";
     
     // Blocking logic for adapted profiles
     const isValid = isDuplicate ? false : (ctx.is_adapted ? finalScore >= 25 : finalScore >= 15);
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