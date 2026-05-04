 import { describe, it, expect } from "vitest";
 import { ProfilePayloadSchema, normalizeProfilePayload } from "../profile-schema";
 import { calculateCompleteness } from "../profile-utils";
 
 describe("Structural Correction: Profile Flow", () => {
   it("should normalize legacy fields and resolve 'Outro' niche", () => {
     const rawData = {
       company_name: "  Premium Business  ",
       voice_tone: "Aggressive", // Legacy field
       communication_tone: "Professional",
       niche: "Outro",
       niche_custom: "Biohacking",
       site_url: "example.com",
       monitored_keywords: "health, energy, performance",
       services_list: "Coaching, Supplements"
     };
 
     const normalized = normalizeProfilePayload(rawData);
 
     expect(normalized.company_name).toBe("Premium Business");
     expect(normalized.communication_tone).toBe("Professional");
     expect((normalized as any).voice_tone).toBeUndefined();
     expect(normalized.niche).toBe("Biohacking");
     expect(normalized.site_url).toBe("https://example.com");
     expect(normalized.monitored_keywords).toEqual(["health", "energy", "performance"]);
     expect(normalized.services_list).toEqual(["Coaching", "Supplements"]);
   });
 
   it("should calculate 100% completeness ONLY when critical fields are confirmed", () => {
     const profile = {
       company_name: "Test",
       niche: "Marketing",
       core_offer: "Offer",
       primary_cta: "CTA",
       communication_tone: "Tone",
       services_list: ["S1"],
       monitored_keywords: ["K1"],
       target_audience: "A1",
       signature_phrases: ["P1"],
       brand_palette: { primary: "#000" },
       short_description: "Bio",
       site_url: "https://x.com",
       market_focus: "local",
       confirmed_fields: ["company_name", "niche", "core_offer", "primary_cta", "communication_tone", "services_list", "monitored_keywords"]
     };
 
     const result = calculateCompleteness(profile as any);
     expect(result.completeness).toBe(100);
     expect(result.isAdapted).toBe(true);
   });
 
   it("should NOT be adapted if any critical field is missing from confirmed_fields", () => {
     const profile = {
       company_name: "Test",
       niche: "Marketing",
       core_offer: "Offer",
       primary_cta: "CTA",
       communication_tone: "Tone",
       services_list: ["S1"],
       monitored_keywords: ["K1"],
       confirmed_fields: ["company_name", "niche", "core_offer"] // missing 4 critical fields
     };
 
     const result = calculateCompleteness(profile as any);
     expect(result.isAdapted).toBe(false);
     expect(result.completeness).toBe(30); // 3 * 10
   });
 });