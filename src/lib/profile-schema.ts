 import { z } from "zod";
 
 /**
  * Official unified payload schema for profile confirmation and saving.
  * Ensures consistency between Frontend validation and Backend RPC contract.
  */
 export const ProfilePayloadSchema = z.object({
   company_name: z.string().min(2, "Nome do negócio muito curto").max(100).transform(s => s.trim()),
   niche: z.string().min(2, "Nicho obrigatório"),
   niche_category: z.string().optional().nullable(),
   niche_custom: z.string().optional().nullable(),
   core_offer: z.string().min(1, "Descreva sua oferta principal").max(500).transform(s => s.trim()),
   main_offer: z.string().optional().nullable(), // Legacy compatibility
   target_audience: z.string().min(1, "Público-alvo obrigatório").max(500).transform(s => s.trim()),
   communication_tone: z.string().min(2, "Tom de comunicação obrigatório"),
   persona: z.string().min(1, "Persona obrigatória").max(1000).transform(s => s.trim()),
   visual_aesthetic: z.string().min(1, "Estética visual obrigatória").max(500).transform(s => s.trim()),
   editorial_pillars: z.preprocess((val) => 
     typeof val === 'string' ? val.split(',').map(s => s.trim()).filter(Boolean) : val, 
     z.array(z.string()).min(1, "Adicione pelo menos um pilar editorial").transform(arr => [...new Set(arr)])
   ),
   primary_cta: z.string().min(2, "CTA obrigatório").max(100),
   short_description: z.string().min(1, "Descrição (Bio) muito curta").max(300).transform(s => s.trim()),
   site_url: z.preprocess((val) => {
     if (!val || typeof val !== 'string') return val;
     let s = val.trim();
     if (s && !/^https?:\/\//i.test(s)) s = `https://${s}`;
     return s;
   }, z.string().url("URL do site inválida").or(z.literal("")).optional().nullable()),
   monitored_keywords: z.preprocess((val) => 
     typeof val === 'string' ? val.split(',').map(s => s.trim()).filter(Boolean) : val, 
     z.array(z.string()).min(1, "Adicione pelo menos uma palavra-chave").transform(arr => [...new Set(arr.map(s => s.toLowerCase()))])
   ),
   excluded_keywords: z.preprocess((val) => 
     typeof val === 'string' ? val.split(',').map(s => s.trim()).filter(Boolean) : val, 
     z.array(z.string()).default([]).transform(arr => [...new Set(arr.map(s => s.toLowerCase()))])
   ),
   competitor_terms: z.preprocess((val) => 
     typeof val === 'string' ? val.split(',').map(s => s.trim()).filter(Boolean) : val, 
     z.array(z.string()).default([]).transform(arr => [...new Set(arr.map(s => s.toLowerCase()))])
   ),
   services_list: z.preprocess((val) => 
     typeof val === 'string' ? val.split(',').map(s => s.trim()).filter(Boolean) : val, 
     z.array(z.string()).min(1, "Adicione pelo menos um tópico de serviço").transform(arr => [...new Set(arr)])
   ),
   preferred_sources: z.array(z.string()).default([]).transform(arr => [...new Set(arr)]),
   market_focus: z.enum(["local", "regional", "nacional", "global"]).default("nacional"),
   brand_palette: z.object({
     primary: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "HEX inválido").or(z.literal("")).optional().nullable(),
     secondary: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "HEX inválido").or(z.literal("")).optional().nullable(),
     accent: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "HEX inválido").or(z.literal("")).optional().nullable(),
   }).optional().nullable(),
  signature_phrases: z.preprocess((val) => 
    typeof val === 'string' ? val.split('\n').map(s => s.trim()).filter(Boolean) : val, 
    z.array(z.string()).default([])
  ),
  forbidden_topics: z.preprocess((val) => 
    typeof val === 'string' ? val.split('\n').map(s => s.trim()).filter(Boolean) : val, 
    z.array(z.string()).default([])
  ),
   confirmed_fields: z.array(z.string()).optional(),
   // Protection against ghost fields
   voice_tone: z.any().optional().refine(val => val === undefined, { message: "Campo obsoleto" }),
   main_goal: z.any().optional().refine(val => val === undefined, { message: "Campo obsoleto" }),
 }).partial();
 
 export type ProfilePayload = z.infer<typeof ProfilePayloadSchema>;
 
 /**
  * Normalizes and cleans the profile payload before sending to RPC.
  */
 export function normalizeProfilePayload(data: any): ProfilePayload {
   const clean = { ...data };
   
   // Remove obsolete fields from the input object
   delete clean.voice_tone;
   delete clean.main_goal;
   delete clean.access_level;
   delete clean.is_adapted;
   delete clean.profile_completeness;
   
   // Consolidate offer fields
   if (clean.main_offer && !clean.core_offer) {
     clean.core_offer = clean.main_offer;
   }
   
   // Resolve "Outro" logic
   if (clean.niche === 'Outro' && clean.niche_custom) clean.niche = clean.niche_custom;
 
   return ProfilePayloadSchema.parse(clean);
 }