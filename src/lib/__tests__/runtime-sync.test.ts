 import { describe, it, expect } from "vitest";
 import { isUserFullyValidated } from "../profile-utils";
 
 describe("Runtime Sync Validation", () => {
   it("should return false for profile with unconfirmed critical fields", () => {
     const profile = {
       company_name: "Test",
       niche: "Marketing",
       core_offer: "Offer",
       primary_cta: "CTA",
       communication_tone: "Tone",
       services_list: ["S1"],
       monitored_keywords: ["K1"],
       confirmed_fields: [] // Empty confirmed fields
     };
     expect(isUserFullyValidated(profile as any)).toBe(false);
   });
 
   it("should return true when all 7 critical fields are confirmed", () => {
     const profile = {
       company_name: "Test",
       niche: "Marketing",
       core_offer: "Offer",
       primary_cta: "CTA",
       communication_tone: "Tone",
       services_list: ["S1"],
       monitored_keywords: ["K1"],
       confirmed_fields: ["company_name", "niche", "core_offer", "primary_cta", "communication_tone", "services_list", "monitored_keywords"]
     };
     expect(isUserFullyValidated(profile as any)).toBe(true);
   });
 
   it("should return true even if secondary fields are missing (Market Focus, site_url, etc)", () => {
     const profile = {
       company_name: "Test",
       niche: "Marketing",
       core_offer: "Offer",
       primary_cta: "CTA",
       communication_tone: "Tone",
       services_list: ["S1"],
       monitored_keywords: ["K1"],
       // market_focus: null, site_url: null
       confirmed_fields: ["company_name", "niche", "core_offer", "primary_cta", "communication_tone", "services_list", "monitored_keywords"]
     };
     expect(isUserFullyValidated(profile as any)).toBe(true);
   });
 });