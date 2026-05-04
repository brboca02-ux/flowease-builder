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

   public static validate(trend: RawTrend, ctx: GenerationContext, existingTrends: string[] = []): ValidationResult {
     const textToMatch = (trend.termo + " " + (trend.contexto || "")).toLowerCase();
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