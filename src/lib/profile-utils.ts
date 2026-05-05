import { Database } from "@/integrations/supabase/types";

export type ContentProfile = Database["public"]["Tables"]["user_content_profile"]["Row"];

export type FieldSource = "user_input" | "site_import" | "inferred" | "default";
 export interface FieldMetadata {
   source: FieldSource;
   last_updated_at: string;
 }
 
 export const CRITICAL_FIELDS = [
  "company_name",
  "niche",
  "core_offer",
  "primary_cta",
  "communication_tone",
  "persona",
  "visual_aesthetic",
  "editorial_pillars",
  "services_list",
  "monitored_keywords"
];
 
  export interface FieldSuggestion {
    suggestion: string;
    reason: string;
  }
  
  export type ProfileSuggestions = Record<string, FieldSuggestion>;
 
 export function calculateCompleteness(profile: Partial<ContentProfile>) {
  let score = 0;
  const pendingFields: string[] = [];
  const unconfirmedFields: string[] = [];
  const confirmedFields = profile.confirmed_fields || [];

    // Critical fields: 10 points each (Total 70)
    // Now we count them as completed if they are FILLED.
    // Confirmation is now a secondary "optimization" layer.
    CRITICAL_FIELDS.forEach((field) => {
      const value = profile[field as keyof ContentProfile];
      const isFilled = value !== null && value !== undefined && 
        (Array.isArray(value) 
          ? (value as any[]).length > 0 
          : (field === 'niche' && value === 'Outro')
            ? !!profile.niche_custom && String(profile.niche_custom).trim().length > 0
            : String(value).trim().length > 0);            

      if (isFilled) {
        score += 10;
      } else {
        pendingFields.push(field);
      }
      
      // Track unconfirmed status separately for visual "Needs Review" badges
      const isConfirmed = confirmedFields.includes(field);
      if (isFilled && !isConfirmed) {
        unconfirmedFields.push(field);
      }
    });

     // Other fields: 5 points each (Total 30) - Only count if filled.
     // Removed 'main_goal' as it is a phantom field not present in the UI.
      const otherFields = ["target_audience", "signature_phrases", "brand_palette", "short_description", "site_url", "market_focus"];
     otherFields.forEach(field => {
       const value = profile[field as keyof ContentProfile];
       const isFilled = field === "brand_palette" 
         ? !!(value as any)?.primary 
         : Array.isArray(value) 
           ? (value as any[]).length > 0 
           : value !== null && value !== undefined && String(value).trim().length > 0;
       
        if (isFilled) {
          score += 5;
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

    // Profile is ready for personalization only when ALL critical fields are confirmed and have values.
    // This no longer blocks usage, but serves as a "readiness" indicator.
    const isReadyForPersonalization = allCriticalConfirmed && !(hasBootstrapSource && isInitialPending);

    return {
      completeness: Math.floor(Math.min(score, 100)),
      pendingFields,
      unconfirmedFields,
      isAdapted: isReadyForPersonalization // Keep property name for compatibility but updated logic
    };
  }
 
 /**
  * Source of truth to determine if a user is fully validated and ready for full access.
  */
 export function isUserFullyValidated(profile: Partial<ContentProfile> | null | undefined): boolean {
   if (!profile) return false;
   
  const { isAdapted } = calculateCompleteness(profile);

  // Profile is never "blocked" anymore. This check now returns whether it's "Optimized".
  // We return true to allow most logic to proceed, but internal components 
  // can check completeness for visual hints.
  return true; 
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
    
    const fingerprintParts = [
      profile.niche || "",
      profile.niche_category || "",
      profile.niche_custom || "",
      profile.core_offer || "",
      profile.target_audience || "",
      profile.communication_tone || "",
      profile.primary_cta || "",
      profile.is_adapted ? "adapted" : "partial",
      (profile.confirmed_fields || [])
        .filter(f => CRITICAL_FIELDS.includes(f))
        .sort()
        .join(","),
      (profile.monitored_keywords || []).sort().join(","),
      (profile.excluded_keywords || []).sort().join(","),
      (profile.preferred_sources || []).sort().join(","),
      profile.market_focus || "",
      profile.last_trends_reset_at || "",
      (profile.services_list || []).sort().join(","),
      (profile.content_angles || []).sort().join(","),
      (profile.diagnostic_queries || []).sort().join(","),
      (profile.trend_queries || []).sort().join(","),
      JSON.stringify(profile.service_groups || {}),
      profile.updated_at || ""
    ];

   return `v1-${fingerprintParts.filter(Boolean).join("|")}`;
   }

export const FIELD_GROUPS = {
  "Perfil de Conteúdo": ["company_name", "site_url", "short_description", "niche"],
  "Voz & Oferta": ["communication_tone", "target_audience", "core_offer", "primary_cta"],
  "Posicionamento": ["persona", "visual_aesthetic", "editorial_pillars"],
  "Monitoramento": ["services_list", "monitored_keywords", "excluded_keywords", "preferred_sources", "market_focus", "competitor_terms"],
  "Identidade Visual": ["brand_palette"],
  "Assinaturas": ["signature_phrases"]
};

export const FIELD_LABELS: Record<string, string> = {
  company_name: "Nome do Negócio",
  site_url: "URL do Site",
  short_description: "Descrição Curta (Bio)",
  niche: "Nicho de Mercado",
  communication_tone: "Tom de Voz",
  target_audience: "Público-alvo",
  persona: "Persona Detalhada",
  visual_aesthetic: "Estética Visual",
  editorial_pillars: "Pilares Editoriais",
  core_offer: "Oferta Principal",
  primary_cta: "Chamada de Ação (CTA)",
  services_list: "Tópicos de Serviço",
  monitored_keywords: "Palavras-chave Monitoradas",
  excluded_keywords: "Termos Excluídos",
  preferred_sources: "Fontes Preferidas",
  market_focus: "Foco de Mercado",
  competitor_terms: "Termos de Concorrentes",
   brand_palette: "Paleta da Marca",
   signature_phrases: "Frases de Assinatura",
 };

export function getFieldSection(field: string): string {
  for (const [section, fields] of Object.entries(FIELD_GROUPS)) {
    if (fields.includes(field)) return section;
  }
  return "Geral";
}

export function getReadablePendingFields(pendingFields: string[]) {
  return pendingFields.map(f => ({
    id: f,
    label: FIELD_LABELS[f] || f,
    section: getFieldSection(f)
  }));
}