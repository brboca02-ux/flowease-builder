 import { describe, it, expect } from 'vitest';
 import { ProfilePayloadSchema, normalizeProfilePayload } from '../profile-schema';
 import { calculateCompleteness, isUserFullyValidated, getProfileFingerprint } from '../profile-utils';
 
 describe('Blindagem do Setup - Testes de Regressão', () => {
   const validBase = {
     company_name: "Test Business",
     niche: "Marketing",
     core_offer: "Consultoria",
     target_audience: "Pequenas Empresas",
     communication_tone: "Profissional",
     primary_cta: "Fale Conosco",
     short_description: "Bio de teste para o negócio.",
     monitored_keywords: ["vendas", "marketing", "leads"],
     services_list: ["SEO", "Ads"],
     confirmed_fields: ["company_name", "niche", "core_offer", "primary_cta", "communication_tone", "services_list", "monitored_keywords"]
   };
 
   it('deve normalizar keywords para arrays de lowercase sem duplicados', () => {
     const data = {
       ...validBase,
       monitored_keywords: "Marketing, Vendas, MARKETING, ",
       excluded_keywords: "SPAM, spam, Lixo"
     };
     const normalized = normalizeProfilePayload(data);
     expect(normalized.monitored_keywords).toEqual(["marketing", "vendas"]);
     expect(normalized.excluded_keywords).toEqual(["spam", "lixo"]);
   });
 
   it('deve validar market_focus como campo real do schema', () => {
     const data = { ...validBase, market_focus: "local" };
     const normalized = normalizeProfilePayload(data);
     expect(normalized.market_focus).toBe("local");
     
     // Teste de valor inválido
     expect(() => normalizeProfilePayload({ ...data, market_focus: "invalid" })).toThrow();
   });
 
   it('deve validar a brand_palette e não bloquear se opcional', () => {
     const withPalette = { 
       ...validBase, 
       brand_palette: { primary: "#FFFFFF", secondary: "#000000", accent: "#FF0000" } 
     };
     const normalized = normalizeProfilePayload(withPalette);
     expect(normalized.brand_palette?.primary).toBe("#FFFFFF");
 
     const withoutPalette = { ...validBase, brand_palette: null };
     expect(() => normalizeProfilePayload(withoutPalette)).not.toThrow();
   });
 
   it('deve gerar fingerprint reativo a mudanças em monitored_keywords e market_focus', () => {
     const f1 = getProfileFingerprint(validBase);
     const f2 = getProfileFingerprint({ ...validBase, market_focus: "global" });
     const f3 = getProfileFingerprint({ ...validBase, monitored_keywords: ["novo", "termo"] });
     
     expect(f1).not.toBe(f2);
     expect(f1).not.toBe(f3);
     expect(f2).not.toBe(f3);
   });
 
   it('deve manter o perfil validado mesmo com market_focus alterado', () => {
     const profile = { ...validBase, market_focus: "regional" };
     expect(isUserFullyValidated(profile as any)).toBe(true);
   });
 });