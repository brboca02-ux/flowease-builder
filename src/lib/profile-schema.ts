 import { z } from "zod";
 
 /**
  * Official unified payload schema for profile confirmation and saving.
  * Ensures consistency between Frontend validation and Backend RPC contract.
  */
 export const ProfilePayloadSchema = z.object({
   company_name: z.string().min(2, "Nome da empresa muito curto").max(100),
   niche: z.string().min(2, "Nicho obrigatório"),
   niche_category: z.string().optional().nullable(),
   niche_custom: z.string().optional().nullable(),
    core_offer: z.string().min(1, "Descreva sua oferta principal").max(500),
   main_offer: z.string().optional().nullable(), // Legacy compatibility
    target_audience: z.string().min(1, "Público-alvo obrigatório").max(500),
   communication_tone: z.string().min(2, "Tom de comunicação obrigatório"),
   primary_cta: z.string().min(2, "CTA obrigatório").max(100),
    short_description: z.string().min(1, "Descrição muito curta").max(300),
   site_url: z.string().url("URL do site inválida").or(z.literal("")).optional().nullable(),
   monitored_keywords: z.array(z.string()).min(1, "Adicione pelo menos uma palavra-chave"),
   services_list: z.array(z.string()).min(1, "Adicione pelo menos um serviço"),
   service_topics: z.array(z.string()).optional().nullable(),
   confirmed_fields: z.array(z.string()).optional(),
   // Protection against obsolete fields
   voice_tone: z.any().optional().refine(val => val === undefined, {
     message: "Campo obsoleto. Use communication_tone."
   }),
 }).partial(); // Keep partial for updates, but use for validation before confirm
 
 export type ProfilePayload = z.infer<typeof ProfilePayloadSchema>;
 
 /**
  * Normalizes and cleans the profile payload before sending to RPC.
  */
 export function normalizeProfilePayload(data: any): ProfilePayload {
   const clean = { ...data };
   
   // Remove obsolete fields
   delete clean.voice_tone;
   
   // Consolidate offer fields
   if (clean.main_offer && !clean.core_offer) {
     clean.core_offer = clean.main_offer;
   }
   
   // Ensure arrays
   if (typeof clean.monitored_keywords === 'string') {
     clean.monitored_keywords = clean.monitored_keywords.split(',').map((s: string) => s.trim()).filter(Boolean);
   }
   if (typeof clean.services_list === 'string') {
     clean.services_list = clean.services_list.split(',').map((s: string) => s.trim()).filter(Boolean);
   }
 
   // Clean URLs
   if (clean.site_url && !clean.site_url.startsWith('http')) {
     clean.site_url = `https://${clean.site_url}`;
   }
 
   return ProfilePayloadSchema.parse(clean);
 }