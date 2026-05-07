/**
 * Generation Context — fonte ÚNICA de verdade para toda geração de conteúdo.
 *
 * Toda camada (prompts visuais, roteiros, hashtags, templates) deve ler aqui.
 * Nunca importar identidade fixa de outro cliente (DSV, etc).
 */
import type { ContentProfile } from "./profile-utils";
import { getProfileFingerprint } from "./profile-utils";

export interface BrandPalette {
  primary: string;
  secondary: string;
  accent: string;
  bg: string;
  text: string;
}

   import { EditorialDNA, DEFAULT_DNA } from "./objective-engine";
 
 export interface GenerationContext {
   /** Identificador para invalidação de cache derivado do perfil. */
   fingerprint: string;
   /** Nome da empresa/marca (fallback: "sua marca"). */
   company_name: string;
   /** Nicho de mercado (fallback: "seu mercado"). */
   niche: string;
   /** Oferta principal (fallback: "sua oferta principal"). */
   core_offer: string;
   /** Categoria padronizada do nicho. */
   niche_category: string;
   /** Valor customizado para nicho 'outro'. */
   niche_custom: string;
   /** ICP / público (fallback: "seu público"). */
   target_audience: string;
   /** Tom de voz (fallback: "profissional e claro"). */
   communication_tone: string;
   /** Paleta da marca (fallback: paleta neutra). */
   brand_palette: BrandPalette;
   /** Palavras-chave do nicho. */
  keywords: string[];
  /** Palavras-chave monitoradas (Trends). */
  monitored_keywords: string[];
  /** Palavras-chave excluídas (Trends). */
  excluded_keywords: string[];
  /** Fontes preferidas. */
  preferred_sources: string[];
  /** Fontes customizadas (URLs/RSS). */
  custom_sources: string[];
  /** Foco de mercado (local, nacional, etc). */
  market_focus: string;
  /** Termos de concorrentes. */
  competitor_terms: string[];
  /** Bordões / frases-marca. */
  signature_phrases: string[];
  /** Tópicos proibidos ou sensíveis. */
  forbidden_topics: string[];
  /** CTA primário sugerido. */
  primary_cta: string;
  /** Tópicos de serviço. */
  service_topics: string[];
  /** Ângulos de conteúdo. */
  content_angles: string[];
  /** Queries de diagnóstico. */
  diagnostic_queries: string[];
  /** Queries de tendências. */
  trend_queries: string[];
  /** Tópicos de templates. */
  template_topics: string[];
  /** Sugestões de CTA (array). */
  cta_suggestions: string[];
  /** Objeto de grupos de serviços refinados. */
  service_groups: any;
  /** true se perfil tem todos os campos críticos confirmados. */
  is_adapted: boolean;
  /** Persona detalhada do público-alvo. */
  persona: string;
  /** Estética visual e estilo (minimalista, bold, etc). */
  visual_aesthetic: string;
  /** Pilares editoriais estratégicos. */
  editorial_pillars: string[];
  /** Versão do motor de prompts. */
  prompt_version: string;
   /** Versão do motor de templates. */
   template_version: string;
   /** Versão do motor de contexto. */
   context_version: string;
    /** DNA Editorial do usuário. */
    editorial_dna: EditorialDNA;
 }

export const NEUTRAL_PALETTE: BrandPalette = {
  primary: "#1e293b",
  secondary: "#64748b",
  accent: "#0ea5e9",
  bg: "#f8fafc",
  text: "#0f172a",
};

 export const CURRENT_VERSIONS = {
   prompt: "v1.0.0",
   template: "v1.0.0",
   context: "v1.0.0",
 };
 
 const FALLBACK: Omit<
   GenerationContext,
   "fingerprint" | "is_adapted" | "prompt_version" | "template_version" | "context_version"
 > = {
   company_name: "sua marca",
   niche: "seu mercado",
   core_offer: "sua oferta principal",
     niche_category: "geral",
     niche_custom: "",
   target_audience: "seu público",
   communication_tone: "profissional e claro",
   brand_palette: NEUTRAL_PALETTE,
    keywords: [],
    monitored_keywords: [],
    excluded_keywords: [],
    preferred_sources: [],
    custom_sources: [],
    market_focus: "nacional",
    competitor_terms: [],
    signature_phrases: [],
    forbidden_topics: [],
    primary_cta: "Chama no Direct para saber mais.",
    service_topics: [],
    content_angles: [],
    diagnostic_queries: [],
    trend_queries: [],
    template_topics: [],
    cta_suggestions: [],
    service_groups: {},
    persona: "",
    visual_aesthetic: "",
   editorial_pillars: [],
   editorial_dna: DEFAULT_DNA,
 };

function val(v: unknown, fallback: string): string {
  if (typeof v !== "string") return fallback;
  const t = v.trim();
  return t.length > 0 ? t : fallback;
}

function mergePalette(p: ContentProfile["brand_palette"]): BrandPalette {
  if (!p || typeof p !== "object") return NEUTRAL_PALETTE;
  const obj = p as Partial<BrandPalette>;
  return {
    primary: obj.primary || NEUTRAL_PALETTE.primary,
    secondary: obj.secondary || NEUTRAL_PALETTE.secondary,
    accent: obj.accent || NEUTRAL_PALETTE.accent,
    bg: obj.bg || NEUTRAL_PALETTE.bg,
    text: obj.text || NEUTRAL_PALETTE.text,
  };
}

/**
 * Constrói o GenerationContext a partir do ContentProfile.
 * Sempre retorna um contexto válido — fallback neutro quando perfil é fraco.
 */
 export function buildGenerationContext(
   profile: Partial<ContentProfile> | null | undefined,
 ): GenerationContext {
   const fingerprint = getProfileFingerprint(profile ?? null);
   const baseContext = {
     fingerprint,
     prompt_version: CURRENT_VERSIONS.prompt,
     template_version: CURRENT_VERSIONS.template,
     context_version: CURRENT_VERSIONS.context,
   };
 
   if (!profile) {
     return {
       ...baseContext,
       ...FALLBACK,
       is_adapted: false,
     };
   }
 
   const editorial_dna = (profile.editorial_dna as unknown as EditorialDNA) || DEFAULT_DNA;
 
   return {
     ...baseContext,
    editorial_dna,
     is_adapted: !!profile.is_adapted,
     company_name: val(profile.company_name, FALLBACK.company_name),
      niche: val(profile.niche, FALLBACK.niche),
      niche_category: val(profile.niche_category, FALLBACK.niche_category),
      niche_custom: val(profile.niche_custom, FALLBACK.niche_custom),
     core_offer: val(profile.core_offer, FALLBACK.core_offer),
     target_audience: val(profile.target_audience, FALLBACK.target_audience),
     communication_tone: val(
       profile.communication_tone,
       FALLBACK.communication_tone,
     ),
      brand_palette: mergePalette(profile.brand_palette ?? null),
      keywords: Array.isArray(profile.keywords)
        ? profile.keywords.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      monitored_keywords: Array.isArray(profile.monitored_keywords)
        ? profile.monitored_keywords.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      excluded_keywords: Array.isArray(profile.excluded_keywords)
        ? profile.excluded_keywords.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      preferred_sources: Array.isArray(profile.preferred_sources)
        ? profile.preferred_sources.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      custom_sources: Array.isArray(profile.custom_sources)
        ? profile.custom_sources.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      market_focus: val(profile.market_focus, FALLBACK.market_focus),
      competitor_terms: Array.isArray(profile.competitor_terms)
        ? profile.competitor_terms.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      signature_phrases: Array.isArray(profile.signature_phrases)
       ? profile.signature_phrases.filter(
           (k): k is string => typeof k === "string" && k.trim().length > 0,
         )
       : [],
     forbidden_topics: Array.isArray(profile.forbidden_topics)
       ? profile.forbidden_topics.filter(
           (k): k is string => typeof k === "string" && k.trim().length > 0,
         )
       : [],
      primary_cta: val(profile.primary_cta || profile.suggested_cta, FALLBACK.primary_cta),
      service_topics: Array.isArray(profile.service_topics)
        ? profile.service_topics.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      content_angles: Array.isArray(profile.content_angles)
        ? profile.content_angles.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      diagnostic_queries: Array.isArray(profile.diagnostic_queries)
        ? profile.diagnostic_queries.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      trend_queries: Array.isArray(profile.trend_queries)
        ? profile.trend_queries.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      template_topics: Array.isArray(profile.template_topics)
        ? profile.template_topics.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      cta_suggestions: Array.isArray(profile.cta_suggestions)
        ? profile.cta_suggestions.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      persona: val(profile.persona, FALLBACK.persona),
      visual_aesthetic: val(profile.visual_aesthetic, FALLBACK.visual_aesthetic),
      editorial_pillars: Array.isArray(profile.editorial_pillars)
        ? profile.editorial_pillars.filter((k): k is string => typeof k === "string" && k.trim().length > 0)
        : [],
      service_groups: profile.service_groups || {},
   };
 }
