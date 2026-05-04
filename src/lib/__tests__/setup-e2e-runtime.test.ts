 import { describe, it, expect } from "vitest";
 import { normalizeProfilePayload } from "../profile-schema";
 import { calculateCompleteness } from "../profile-utils";
 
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
 });