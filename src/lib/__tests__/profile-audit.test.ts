import { describe, it, expect } from "vitest";
import { calculateCompleteness, isUserFullyValidated } from "../profile-utils";

describe("Profile Audit & Completeness", () => {
  it("should reach 100% when all visible fields are filled and confirmed", () => {
    const profile = {
      company_name: "Test Co",
      niche: "Marketing",
      core_offer: "Selling stuff",
      primary_cta: "Buy now",
      communication_tone: "Professional",
      services_list: ["Service 1"],
      monitored_keywords: ["Keyword 1"],
      target_audience: "Everyone",
      signature_phrases: ["Test phrase"],
      brand_palette: { primary: "#000000" },
      short_description: "A short bio",
       site_url: "https://test.com",
       market_focus: "Global",
      confirmed_fields: [
        "company_name",
        "niche",
        "core_offer",
        "primary_cta",
        "communication_tone",
        "services_list",
        "monitored_keywords"
      ]
    };

    const result = calculateCompleteness(profile as any);
    expect(result.completeness).toBe(100);
    expect(result.isAdapted).toBe(true);
    expect(result.pendingFields).toHaveLength(0);
    expect(isUserFullyValidated(profile as any)).toBe(true);
  });

  it("should be adapted but not fully validated if some other fields are missing", () => {
    const profile = {
      company_name: "Test Co",
      niche: "Marketing",
      core_offer: "Selling stuff",
      primary_cta: "Buy now",
      communication_tone: "Professional",
      services_list: ["Service 1"],
      monitored_keywords: ["Keyword 1"],
      // missing target_audience, signature, brand_palette, short_description, site_url
      confirmed_fields: [
        "company_name",
        "niche",
        "core_offer",
        "primary_cta",
        "communication_tone",
        "services_list",
        "monitored_keywords"
      ]
    };

    const result = calculateCompleteness(profile as any);
    // 7 critical * 10 = 70. 0 other fields = 0. Total 70.
    expect(result.completeness).toBe(70);
    expect(result.isAdapted).toBe(true);
    // Sem mascaramento: críticos confirmados liberam acesso, mesmo com 70%.
    expect(isUserFullyValidated(profile as any)).toBe(true);
  });

   it("should reach ~95% if only one other field is missing", () => {
    const profile = {
      company_name: "Test Co",
      niche: "Marketing",
      core_offer: "Selling stuff",
      primary_cta: "Buy now",
      communication_tone: "Professional",
      services_list: ["Service 1"],
      monitored_keywords: ["Keyword 1"],
      target_audience: "Everyone",
      signature_phrases: ["Test phrase"],
      brand_palette: { primary: "#000000" },
      short_description: "A short bio",
      // site_url missing
      confirmed_fields: [
        "company_name",
        "niche",
        "core_offer",
        "primary_cta",
        "communication_tone",
        "services_list",
        "monitored_keywords"
      ]
    };

     const result = calculateCompleteness(profile as any);
      // 70 (critical) + 5 * 5 (other) = 70 + 25 = 95. 
      expect(result.completeness).toBe(95);
      expect(isUserFullyValidated(profile as any)).toBe(true);
   });

  it("should NOT be adapted if a critical field is not confirmed", () => {
    const profile = {
      company_name: "Test Co",
      niche: "Marketing",
      core_offer: "Selling stuff",
      primary_cta: "Buy now",
      communication_tone: "Professional",
      services_list: ["Service 1"],
      monitored_keywords: ["Keyword 1"],
      confirmed_fields: [
        "company_name",
        "niche",
        "core_offer",
        "primary_cta"
        // communication_tone, services_list, monitored_keywords NOT confirmed
      ]
    };

    const result = calculateCompleteness(profile as any);
    expect(result.isAdapted).toBe(false);
  });
});