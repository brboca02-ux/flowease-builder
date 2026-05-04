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
 
 }