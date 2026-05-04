 import { supabase } from "@/integrations/supabase/client";
 import { ValidationResult } from "./ValidationPipeline";
 import { RawTrend } from "./TrendCaptureEngine";
 
 export interface AuditLogEntry {
   profile_id?: string;
   signal_id: string;
   source: string;
   title: string;
   summary?: string;
   url?: string;
   matched_terms: string[];
   semantic_score: number;
   profile_match_score: number;
   source_confidence: number;
   accepted: boolean;
   rejection_reason?: string;
   fallback_applied: boolean;
   raw_payload: any;
 }
 
 export class TrendAuditService {
   public static async logSignal(
     trend: RawTrend,
     validation: ValidationResult,
     profileId?: string,
    executionId?: string,
    rejectionReason?: string
    ) {
      if (typeof window === 'undefined' && process.env.NODE_ENV === 'test') return;
      try {
        const payload = `${trend.termo}|${trend.origem}|${trend.url || ''}`;
        const fingerprint = typeof btoa !== 'undefined' 
          ? btoa(payload) 
          : (typeof Buffer !== 'undefined' ? Buffer.from(payload).toString('base64') : payload);

        const { error } = await supabase.from("trend_capture_logs").insert({
         profile_id: profileId,
        execution_id: executionId,
        fingerprint: fingerprint,
        signal_id: trend.termo + "_" + trend.origem + "_" + (trend.data || ""),
         source: trend.origem,
         title: trend.termo,
         summary: trend.contexto,
         url: trend.url,
         matched_terms: validation.metadata.termsDetected,
         semantic_score: validation.semanticScore,
         profile_match_score: validation.profileMatchScore,
         source_confidence: validation.metadata.confidenceScore,
         accepted: validation.isValid,
         rejection_reason: rejectionReason || (validation.isDuplicate ? "Duplicado" : !validation.isValid ? "Score insuficiente" : undefined),
         fallback_applied: validation.metadata.fallbackApplied,
         raw_payload: trend.metadata || trend
       });
 
       if (error) console.error("[TrendAudit] Error logging signal:", error);
     } catch (e) {
       console.error("[TrendAudit] Fatal error logging signal:", e);
     }
   }
 
   public static async getLogs(profileId?: string, limit = 50) {
     let query = supabase
       .from("trend_capture_logs")
       .select("*")
       .order("created_at", { ascending: false })
       .limit(limit);
     
     if (profileId) {
       query = query.eq("profile_id", profileId);
     }
 
     const { data, error } = await query;
     if (error) throw error;
     return data;
   }
 }