/**
 * Shared Generation Context for Edge Functions.
 * Mirrors the client-side shape for consistency.
 */

export interface BrandPalette {
  primary: string;
  secondary: string;
  accent: string;
  bg: string;
  text: string;
}

export interface GenerationContext {
  fingerprint: string;
  company_name: string;
  niche: string;
  core_offer: string;
  target_audience: string;
  communication_tone: string;
  brand_palette: BrandPalette;
  keywords: string[];
  signature_phrases: string[];
  forbidden_topics: string[];
  primary_cta: string;
  is_adapted: boolean;
  prompt_version: string;
  template_version: string;
  context_version: string;
}

export const CURRENT_VERSIONS = {
  prompt: "v1.0.0",
  template: "v1.0.0",
  context: "v1.0.0",
};

export const NEUTRAL_PALETTE: BrandPalette = {
  primary: "#1e293b",
  secondary: "#64748b",
  accent: "#0ea5e9",
  bg: "#f8fafc",
  text: "#0f172a",
};

const FALLBACK: Omit<
  GenerationContext,
  "fingerprint" | "is_adapted" | "prompt_version" | "template_version" | "context_version"
> = {
  company_name: "sua marca",
  niche: "seu mercado",
  core_offer: "sua oferta principal",
  target_audience: "seu público",
  communication_tone: "profissional e claro",
  brand_palette: NEUTRAL_PALETTE,
  keywords: [],
  signature_phrases: [],
  forbidden_topics: [],
  primary_cta: "Chama no Direct para saber mais.",
};

function val(v: unknown, fallback: string): string {
  if (typeof v !== "string") return fallback;
  const t = v.trim();
  return t.length > 0 ? t : fallback;
}

export function buildGenerationContext(
  profile: any,
  fingerprint: string
): GenerationContext {
  const baseContext = {
    fingerprint,
    prompt_version: CURRENT_VERSIONS.prompt,
    template_version: CURRENT_VERSIONS.template,
    context_version: CURRENT_VERSIONS.context,
  };

  if (!profile) {
    return { ...baseContext, ...FALLBACK, is_adapted: false };
  }

  const palette = profile.brand_palette || {};

  return {
    ...baseContext,
    is_adapted: !!profile.is_adapted,
    company_name: val(profile.company_name, FALLBACK.company_name),
    niche: val(profile.niche, FALLBACK.niche),
    core_offer: val(profile.core_offer, FALLBACK.core_offer),
    target_audience: val(profile.target_audience, FALLBACK.target_audience),
    communication_tone: val(
      profile.communication_tone || profile.voice_tone,
      FALLBACK.communication_tone
    ),
    brand_palette: {
      primary: palette.primary || NEUTRAL_PALETTE.primary,
      secondary: palette.secondary || NEUTRAL_PALETTE.secondary,
      accent: palette.accent || NEUTRAL_PALETTE.accent,
      bg: palette.bg || NEUTRAL_PALETTE.bg,
      text: palette.text || NEUTRAL_PALETTE.text,
    },
    keywords: Array.isArray(profile.keywords) ? profile.keywords : [],
    signature_phrases: Array.isArray(profile.signature_phrases) ? profile.signature_phrases : [],
    forbidden_topics: Array.isArray(profile.forbidden_topics) ? profile.forbidden_topics : [],
    primary_cta: val(profile.primary_cta || profile.suggested_cta, FALLBACK.primary_cta),
  };
}
