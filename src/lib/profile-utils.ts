import { Database } from "@/integrations/supabase/types";

type ContentProfile = Database["public"]["Tables"]["user_content_profile"]["Row"];

export const CRITICAL_FIELDS = [
  "company_name",
  "niche",
  "core_offer",
  "site_url",
  "primary_cta",
  "communication_tone",
];

export function calculateCompleteness(profile: Partial<ContentProfile>) {
  let score = 0;
  const pendingFields: string[] = [];

  // Critical fields: 12 points each (Total 72)
  CRITICAL_FIELDS.forEach((field) => {
    const value = profile[field as keyof ContentProfile];
    if (value && String(value).trim().length > 0) {
      score += 12;
    } else {
      pendingFields.push(field);
    }
  });

  // Other fields: 7 points each (Total 28)
  if (profile.target_audience && profile.target_audience.trim().length > 0) score += 7;
  else pendingFields.push("target_audience");

  if (profile.short_description && profile.short_description.trim().length > 0) score += 7;
  else pendingFields.push("short_description");

  if (profile.signature_phrases && profile.signature_phrases.length > 0) score += 7;
  else pendingFields.push("signature_phrases");

  if (profile.main_goal && profile.main_goal.trim().length > 0) score += 7;
  else pendingFields.push("main_goal");

  return {
    completeness: Math.min(score, 100),
    pendingFields,
  };
}