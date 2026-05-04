import { Database } from "@/integrations/supabase/types";

export type ContentProfile = Database["public"]["Tables"]["user_content_profile"]["Row"];

export type FieldSource = "user_input" | "site_import" | "inferred" | "default";
export type FieldConfidence = "high" | "medium" | "low";

export interface FieldMetadata {
  source: FieldSource;
  confidence: FieldConfidence;
  last_updated_at: string;
}

export const CRITICAL_FIELDS = [
  "company_name",
  "niche",
  "core_offer",
  "short_description",
  "site_url",
  "primary_cta",
  "voice_tone",
  "services_list",
  "monitored_keywords"
];
 
 export interface FieldSuggestion {
   suggestion: string;
   reason: string;
   confidence: FieldConfidence;
 }
 
 export type ProfileSuggestions = Record<string, FieldSuggestion>;

export function calculateCompleteness(profile: Partial<ContentProfile>) {
  let score = 0;
  const pendingFields: string[] = [];
  const unconfirmedFields: string[] = [];
  const confirmedFields = profile.confirmed_fields || [];

   // Critical fields: 10 points each (Total 70) - ONLY count if confirmed.
   // Previously: Filled = 5pts, Confirmed = 10pts.
   // Now: Only Confirmed counts towards real maturity.
    CRITICAL_FIELDS.forEach((field) => {
      const value = profile[field as keyof ContentProfile];
      const isFilled = value !== null && value !== undefined && (
        Array.isArray(value) 
          ? value.length > 0 
          : String(value).trim().length > 0
      );
      const isConfirmed = confirmedFields.includes(field);

      // Only count score if filled AND confirmed
      if (isConfirmed && isFilled) {
        score += 10;
      } else {
        pendingFields.push(field);
        if (isFilled && !isConfirmed) {
          unconfirmedFields.push(field);
        }
      }
    });

    // Other fields: 7.5 points each (Total 30) - Only count if filled.
    const otherFields = ["target_audience", "signature_phrases", "main_goal", "brand_palette"];
    otherFields.forEach(field => {
      const value = profile[field as keyof ContentProfile];
      const isFilled = field === "brand_palette" 
        ? !!(value as any)?.primary 
        : Array.isArray(value) 
          ? value.length > 0 
          : value && String(value).trim().length > 0;
      
      if (isFilled) {
        score += 7.5;
      } else {
        pendingFields.push(field);
      }
    });

   // Profile is adapted only when ALL critical fields are confirmed and have values,
   // and it's NOT a bootstrap-only profile in its initial state.
   const hasBootstrapSource = profile.profile_source === 'bootstrap';
   const isInitialPending = profile.profile_status === 'pending_review';
   
   const allCriticalConfirmed = CRITICAL_FIELDS.every(f => {
     const val = profile[f as keyof ContentProfile];
     return confirmedFields.includes(f) && val && String(val).trim().length > 0;
   });

   // If it's pure bootstrap and still pending_review, it CANNOT be adapted.
   const isAdapted = allCriticalConfirmed && !(hasBootstrapSource && isInitialPending);

    return {
      completeness: Math.floor(Math.min(score, 100)),
      pendingFields,
      unconfirmedFields,
      isAdapted
    };
  }
 
 /**
  * Source of truth to determine if a user is fully validated and ready for full access.
  */
 export function isUserFullyValidated(profile: Partial<ContentProfile> | null | undefined): boolean {
   if (!profile) return false;
   
   const { isAdapted, completeness } = calculateCompleteness(profile);
   
   // Rule: Must be adapted (all critical fields confirmed) AND reached high completeness.
   // We use 95 instead of 100 because brand_palette or some secondary field might be optional.
   return isAdapted && completeness >= 95;
 }
 
 /**
  * Generates a context fingerprint for cache invalidation.
  * If this fingerprint changes, modules like Trends and Templates should refetch/rerank.
  */
 /**
  * Generates a stable context fingerprint for cache invalidation.
  * Focuses on semantic fields that impact ranking and personalization.
  */
  /**
   * Generates a unique context fingerprint for a user profile.
   * This is used as the single source of truth for caching and reranking
   * in personalized modules like Trends and Templates.
   */
  export function getProfileFingerprint(profile: Partial<ContentProfile> | null | undefined): string {
    if (!profile) return "anonymous-v1";
    
    // All semantic fields that impact ranking and personalization logic
    const fingerprintParts = [
      profile.niche || "",
      profile.niche_category || "",
      profile.niche_custom || "",
      profile.core_offer || "",
      profile.target_audience || "",
      profile.voice_tone || "",
      profile.is_adapted ? "adapted" : "partial",
      // Status of confirmed fields is critical for matching precision
      (profile.confirmed_fields || [])
        .filter(f => CRITICAL_FIELDS.includes(f))
        .sort()
        .join(","),
      // TRENDS-SPECIFIC: keywords and exclusions directly impact ranking
      (profile.monitored_keywords || []).sort().join(","),
      (profile.excluded_keywords || []).sort().join(","),
      (profile.preferred_sources || []).sort().join(","),
      profile.market_focus || "",
      // Use last_trends_reset_at to force deep refresh
      profile.last_trends_reset_at || "",
      (profile.services_list || []).sort().join(","),
      (profile.content_angles || []).sort().join(","),
      (profile.diagnostic_queries || []).sort().join(","),
      (profile.trend_queries || []).sort().join(","),
      JSON.stringify(profile.service_groups || {}),
      // Use updated_at to force refresh when profile is saved
      profile.updated_at || ""
    ];

     return `v1-${fingerprintParts.join("|")}`;
   }