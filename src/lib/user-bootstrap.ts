 import { supabase } from "@/integrations/supabase/client";
 import { handleSingleQuery } from "./supabase-utils";
 import type { Database } from "@/integrations/supabase/types";
 import type { User } from "@supabase/supabase-js";
 
 export type BootstrapStage = "authenticating" | "creating_profile" | "ready" | "failed";
 
 export interface BootstrapResult {
   success: boolean;
   error?: string;
   profile?: Database["public"]["Tables"]["profiles"]["Row"];
   contentProfile?: Database["public"]["Tables"]["user_content_profile"]["Row"];
 }
 
 /**
  * Central bootstrap routine for user onboarding and session re-entry.
  * Ensures 'profiles' and 'user_content_profile' exist with safe defaults.
  */
 export async function bootstrapUserProfile(user: User): Promise<BootstrapResult> {
   if (!user) return { success: false, error: "Usuário não fornecido" };
   
   try {
     const traceId = Math.random().toString(36).substring(7);
     console.log(`[Bootstrap:${traceId}] Starting for user ${user.id} (${user.email || 'anon'})`);
 
     // 1. Ensure primary 'profiles' row exists
     const profileData: Partial<Database["public"]["Tables"]["profiles"]["Insert"]> = {
       user_id: user.id,
       display_name: user.user_metadata?.full_name || user.email?.split('@')[0] || "Usuário",
       updated_at: new Date().toISOString()
     };
 
     const profileQuery = supabase
       .from("profiles")
       .upsert(profileData as any, { onConflict: 'user_id' })
       .select("*")
       .maybeSingle();
 
     const profileRow = await handleSingleQuery<Database["public"]["Tables"]["profiles"]["Row"]>(profileQuery, {
       table: "profiles",
       operation: "upsert",
       filter: `user_id=${user.id}`,
       origin: "bootstrapUserProfile:profiles"
     });
 
     // 2. Ensure 'user_content_profile' exists with safe defaults
     // This prevents "required record not found" errors in standard queries.
     const contentDefaults: Partial<Database["public"]["Tables"]["user_content_profile"]["Insert"]> = {
       user_id: user.id,
       company_name: profileRow?.display_name || "Meu Negócio",
       niche: "Negócio Local",
       voice_tone: "Profissional",
       target_audience: "Público Geral",
       core_offer: "Serviço Principal",
       suggested_cta: "Saiba mais",
       profile_status: 'pending_review',
       profile_source: 'bootstrap',
       profile_completeness: 20,
      pending_fields: ['site_url', 'description'],
      main_goal: 'gerar presença digital',
      short_description: 'Serviços de qualidade para o mercado local.',
      primary_cta: 'Saiba mais',
      communication_tone: 'Profissional',
       updated_at: new Date().toISOString()
     };
 
     const contentQuery = supabase
       .from("user_content_profile")
       .upsert(contentDefaults as any, { onConflict: 'user_id' })
       .select("*")
       .maybeSingle();
 
     const contentRow = await handleSingleQuery<Database["public"]["Tables"]["user_content_profile"]["Row"]>(contentQuery, {
       table: "user_content_profile",
       operation: "upsert",
       filter: `user_id=${user.id}`,
       origin: "bootstrapUserProfile:content_profile"
     });
 
     console.log(`[Bootstrap:${traceId}] Success for user ${user.id}`);
     return {
       success: true,
       profile: profileRow || undefined,
       contentProfile: contentRow || undefined
     };
    } catch (err: any) {
      console.error(`[Bootstrap] Critical failure for user ${user.id}:`, err);
      return {
        success: false,
        error: err.message || err.details || "Erro desconhecido no bootstrap"
      };
    }
 }