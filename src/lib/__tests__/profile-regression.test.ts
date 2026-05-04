 import { describe, it, expect } from "vitest";
 import { calculateCompleteness, isUserFullyValidated } from "../profile-utils";
 import { normalizeProfilePayload } from "../profile-schema";
 
 describe("Profile Flow Regression Suite", () => {
   const fullValidProfile = {
     company_name: "Premium Biz",
     niche: "Marketing",
     core_offer: "Growth",
     primary_cta: "Book Call",
     communication_tone: "Professional",
     services_list: ["SEO"],
     monitored_keywords: ["rank"],
     confirmed_fields: ["company_name", "niche", "core_offer", "primary_cta", "communication_tone", "services_list", "monitored_keywords"]
   };
 
   it("should validate a complete profile correctly", () => {
     const result = calculateCompleteness(fullValidProfile as any);
     expect(result.isAdapted).toBe(true);
     expect(isUserFullyValidated(fullValidProfile as any)).toBe(true);
   });
 
   it("should reject validation if a critical field is NOT confirmed", () => {
     const incomplete = { ...fullValidProfile, confirmed_fields: ["company_name"] };
     const result = calculateCompleteness(incomplete as any);
     expect(result.isAdapted).toBe(false);
     expect(isUserFullyValidated(incomplete as any)).toBe(false);
   });
 
   it("should normalize URLs and lists automatically", () => {
     const raw = {
       company_name: "Test",
       site_url: "google.com",
       monitored_keywords: "a, b , c "
     };
     const normalized = normalizeProfilePayload(raw);
     expect(normalized.site_url).toBe("https://google.com");
     expect(normalized.monitored_keywords).toEqual(["a", "b", "c"]);
   });
 
   it("should handle 'Outro' niche resolution correctly", () => {
     const raw = { niche: "Outro", niche_custom: "Specialist" };
     const normalized = normalizeProfilePayload(raw);
     expect(normalized.niche).toBe("Specialist");
   });
 
   it("should identify ghost fields and prevent them from leaking", () => {
     const raw = { voice_tone: "Aggressive", main_goal: "Win" };
     const normalized = normalizeProfilePayload(raw);
     expect((normalized as any).voice_tone).toBeUndefined();
     expect((normalized as any).main_goal).toBeUndefined();
   });
 });