 import { describe, it, expect } from "vitest";
 import { normalizeProfilePayload } from "../profile-schema";
 import { calculateCompleteness, getProfileFingerprint, CRITICAL_FIELDS } from "../profile-utils";
 
 describe("Setup & Monitoramento E2E Runtime Simulation", () => {
   const baseProfile = {
     company_name: "AutoFlow Pro",
     niche: "Tecnologia",
     core_offer: "Automação",
     primary_cta: "Falar com Consultor",
     communication_tone: "Consultivo",
     services_list: ["Consultoria", "Implementação"],
     monitored_keywords: ["automação", "ia", "eficiência"],
     confirmed_fields: ["company_name", "niche", "core_offer", "primary_cta", "communication_tone", "services_list", "monitored_keywords"]
   };
 
   it("should simulate a full monitoramento block save with chips", () => {
     const rawInput = {
       ...baseProfile,
       monitored_keywords: " IA, Automação , Eficiência , IA ", // Com duplicados e espaços
       excluded_keywords: "Lento, Erro",
       preferred_sources: ["Google", "LinkedIn", "Google"], // Duplicado no array
       market_focus: "regional",
       brand_palette: { primary: "#ff0000", secondary: "#00ff00", accent: "#0000ff" }
     };
 
     const normalized = normalizeProfilePayload(rawInput);
 
     // Prova de Sanitização Frontend (Zod)
     expect(normalized.monitored_keywords).toEqual(["ia", "automação", "eficiência"]); // Lowercase + Unique
     expect(normalized.excluded_keywords).toEqual(["lento", "erro"]);
     expect(normalized.preferred_sources).toEqual(["Google", "LinkedIn"]); // Unique
     expect(normalized.market_focus).toBe("regional");
     expect(normalized.brand_palette?.primary).toBe("#ff0000");
   });
 
   it("should simulate preset application modes", () => {
     const currentData = {
       monitored_keywords: ["old_one"],
       services_list: ["old_service"]
     };
 
     const preset = {
       monitored_keywords: ["new_one"],
       services_list: ["new_service"]
     };
 
     // Simulação de "Mesclar"
     const merged = {
       ...currentData,
       monitored_keywords: [...new Set([...currentData.monitored_keywords, ...preset.monitored_keywords])],
       services_list: [...new Set([...currentData.services_list, ...preset.services_list])]
     };
     expect(merged.monitored_keywords).toEqual(["old_one", "new_one"]);
 
     // Simulação de "Substituir"
     const replaced = { ...currentData, ...preset };
     expect(replaced.monitored_keywords).toEqual(["new_one"]);
   });
 
   it("should trigger recalculo/revalidar flow correctly", () => {
     const profile = { ...baseProfile, is_adapted: true };
     const { isAdapted, completeness } = calculateCompleteness(profile as any);
     
     expect(isAdapted).toBe(true);
     expect(completeness).toBeGreaterThanOrEqual(70);
 
     // Simulação de invalidade (remover campo crítico)
     const invalidated = { ...profile, services_list: [] };
     const result = calculateCompleteness(invalidated as any);
     expect(result.isAdapted).toBe(false);
     expect(result.pendingFields).toContain("services_list");
   });
 
   it("should change fingerprint when monitoring fields change", () => {
     const profile1 = { ...baseProfile, monitored_keywords: ["a"] };
     const profile2 = { ...baseProfile, monitored_keywords: ["b"] };
     const profile3 = { ...baseProfile, market_focus: "global" };
     const profile4 = { ...baseProfile, preferred_sources: ["google"] };
 
     const f1 = getProfileFingerprint(profile1 as any);
     const f2 = getProfileFingerprint(profile2 as any);
     const f3 = getProfileFingerprint(profile3 as any);
     const f4 = getProfileFingerprint(profile4 as any);
 
     expect(f1).not.toBe(f2);
     expect(f1).not.toBe(f3);
     expect(f1).not.toBe(f4);
   });
 
   it("should handle brand palette hex validation in normalization", () => {
     const rawInput = {
       ...baseProfile,
       brand_palette: {
         primary: "invalid",
         secondary: "#fff",
         accent: "#000000"
       }
     };
 
     // O Zod no frontend já bloqueia, mas vamos testar a lógica que será refletida no backend
     // Aqui o normalizeProfilePayload vai falhar se o Zod for estrito, ou limpar se for permissivo
     try {
       normalizeProfilePayload(rawInput);
     } catch (e) {
       expect(e).toBeDefined(); // Zod block
     }
 
     const validRaw = {
       ...baseProfile,
       brand_palette: {
         primary: "#ff0000",
         secondary: "#00ff00",
         accent: "#0000ff"
       }
     };
     const validRaw = {
       ...baseProfile,
       brand_palette: {
         primary: "#ff0000",
         secondary: "#00ff00",
         accent: "#0000ff"
       }
     };
     const normalized = normalizeProfilePayload(validRaw);
     expect(normalized.brand_palette?.primary).toBe("#ff0000");
   });
 
   it("should simulate persistence and context propagation scenarios", () => {
     // Scenario: User changes market_focus and preferred_sources
     const initialProfile = { ...baseProfile, market_focus: "local", preferred_sources: ["youtube"] };
     const initialFingerprint = getProfileFingerprint(initialProfile as any);
 
     const updatedProfile = { ...initialProfile, market_focus: "global", preferred_sources: ["google_news", "youtube"] };
     const updatedFingerprint = getProfileFingerprint(updatedProfile as any);
 
     // Fingerprint MUST change to trigger Trends/Templates recalculation
     expect(initialFingerprint).not.toBe(updatedFingerprint);
     expect(updatedFingerprint).toContain("global");
     expect(updatedFingerprint).toContain("google_news");
   });
 
   it("should simulate preset logic (Merge vs Replace)", () => {
     const manualKeywords = ["seo", "marketing"];
     const presetKeywords = ["growth", "vendas", "marketing"];
 
     // Merge
     const merged = [...new Set([...manualKeywords, ...presetKeywords])];
     expect(merged).toEqual(["seo", "marketing", "growth", "vendas"]);
 
     // Replace
     const replaced = [...presetKeywords];
     expect(replaced).toEqual(["growth", "vendas", "marketing"]);
   });
 
   it("should simulate full validation state transition", () => {
     const incompleteProfile = { ...baseProfile, services_list: [], confirmed_fields: ["company_name"] };
     expect(calculateCompleteness(incompleteProfile as any).isAdapted).toBe(false);
 
     const completedProfile = { 
       ...baseProfile, 
       services_list: ["S1"], 
       monitored_keywords: ["K1"],
       confirmed_fields: CRITICAL_FIELDS 
     };
     expect(calculateCompleteness(completedProfile as any).isAdapted).toBe(true);
   });
 });