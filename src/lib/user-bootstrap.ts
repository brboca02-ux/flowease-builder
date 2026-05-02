 import { supabase } from "@/integrations/supabase/client";
 import { handleSingleQuery } from "./supabase-utils";
 import { CRITICAL_FIELDS } from "./profile-utils";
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
  * Logs a bootstrap attempt failure to the database for diagnostics.
  * Diferencia tipos de erro (Permissão, Banco, Rede, Fluxo).
  */
 async function logBootstrapError(user: User, stage: string, attempt: number, error: any, traceId: string) {
   try {
     const errorType = 
       error?.code === '42501' || error?.message?.includes('RLS') ? 'PERMISSION_ERROR' :
       error?.code?.startsWith('23') ? 'INTEGRITY_ERROR' :
       error?.status >= 500 ? 'SERVER_ERROR' :
       error?.message === 'Failed to fetch' ? 'NETWORK_ERROR' : 'FLOW_ERROR';

     await supabase.from("bootstrap_logs").insert({
       user_id: user.id,
       stage,
       attempt,
       error_message: `${errorType}: ${error?.message || String(error)}`,
       error_details: {
         type: errorType,
         code: error?.code,
         details: error?.details,
         hint: error?.hint,
         status: error?.status
       },
       origin: "user-bootstrap.ts",
       trace_id: traceId
     });
   } catch (logErr) {
     console.error("[Bootstrap:Logger] Failed to persist log:", logErr);
   }
 }

 // Dedupe em-flight: garante que múltiplos triggers (refresh, callback, re-render,
 // múltiplos eventos auth) não disparem bootstraps concorrentes para o mesmo user.
 const inFlight = new Map<string, Promise<BootstrapResult>>();
 const succeeded = new Set<string>();

 async function runBootstrapInternal(user: User, traceId: string, attempt: number): Promise<BootstrapResult> {
   console.log(`[Bootstrap:${traceId}] Starting for user ${user.id} (${user.email || 'anon'})`);

   // 1. Ensure primary 'profiles' row exists
   let profileRow;
   try {
     const profileData: Partial<Database["public"]["Tables"]["profiles"]["Insert"]> = {
       user_id: user.id,
       display_name: user.user_metadata?.full_name || user.email?.split('@')[0] || "Usuário",
       updated_at: new Date().toISOString()
     };

     // Timeout wrapper for network degradation resilience
     const profilePromise = supabase
       .from("profiles")
       .upsert(profileData as any, { onConflict: 'user_id' })
       .select("*")
       .maybeSingle();

     profileRow = await Promise.race([
       handleSingleQuery<Database["public"]["Tables"]["profiles"]["Row"]>(profilePromise, {
         table: "profiles",
         operation: "upsert",
         filter: `user_id=${user.id}`,
         origin: "bootstrapUserProfile:profiles"
       }),
       new Promise<never>((_, reject) => 
         setTimeout(() => reject(new Error("Timeout: profiles_upsert")), 15000)
       )
     ]);
   } catch (err) {
     await logBootstrapError(user, "profiles_upsert", attempt, err, traceId);
     throw err;
   }

   // 2. Ensure 'user_content_profile' exists with safe defaults (idempotente via PK user_id)
   let contentRow;
   try {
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
        profile_completeness: 0,
        pending_fields: CRITICAL_FIELDS,
        confirmed_fields: [],
        is_adapted: false,
       main_goal: 'gerar presença digital',
       short_description: 'Serviços de qualidade para o mercado local.',
       primary_cta: 'Saiba mais',
       communication_tone: 'Profissional',
       updated_at: new Date().toISOString()
     };

     // ignoreDuplicates evita sobrescrever campos já enriquecidos pelo usuário
     const contentQuery = supabase
       .from("user_content_profile")
       .upsert(contentDefaults as any, { onConflict: 'user_id', ignoreDuplicates: true })
       .select("*")
       .maybeSingle();

     contentRow = await Promise.race([
       handleSingleQuery<Database["public"]["Tables"]["user_content_profile"]["Row"]>(contentQuery, {
         table: "user_content_profile",
         operation: "upsert",
         filter: `user_id=${user.id}`,
         origin: "bootstrapUserProfile:content_profile"
       }, { required: false }),
       new Promise<never>((_, reject) => 
         setTimeout(() => reject(new Error("Timeout: content_profile_upsert")), 15000)
       )
     ]);

     // Se já existia (ignoreDuplicates não retorna), busca
     if (!contentRow) {
       const fetchQuery = supabase
         .from("user_content_profile")
         .select("*")
         .eq("user_id", user.id)
         .maybeSingle();
       
       contentRow = await Promise.race([
         handleSingleQuery<Database["public"]["Tables"]["user_content_profile"]["Row"]>(fetchQuery, {
           table: "user_content_profile",
           operation: "select",
           filter: `user_id=${user.id}`,
           origin: "bootstrapUserProfile:content_profile_refetch"
         }, { required: false }),
         new Promise<never>((_, reject) => 
           setTimeout(() => reject(new Error("Timeout: content_profile_refetch")), 15000)
         )
       ]);
     }
   } catch (err) {
     await logBootstrapError(user, "content_profile_upsert", attempt, err, traceId);
     throw err;
   }

   console.log(`[Bootstrap:${traceId}] Success for user ${user.id}`);
   return {
     success: true,
     profile: profileRow || undefined,
     contentProfile: contentRow || undefined
   };
 }
 
 /**
  * Central bootstrap routine for user onboarding and session re-entry.
  * Ensures 'profiles' and 'user_content_profile' exist with safe defaults.
  *
  * Garantias:
  * - Idempotente (upsert por PK user_id; sucesso é cacheado por sessão).
  * - Dedupe em-flight: chamadas concorrentes para o mesmo user reusam a mesma Promise.
  * - Retry com backoff exponencial limitado (3 tentativas: 0ms, 400ms, 1200ms).
  * - Sem loop infinito (maxAttempts hardcoded), sem falso sucesso (erro propaga).
  */
 export async function bootstrapUserProfile(user: User): Promise<BootstrapResult> {
   if (!user) return { success: false, error: "Usuário não fornecido" };

   // Já bootstrapado nesta sessão? Retorna sucesso imediato (idempotência).
   if (succeeded.has(user.id)) {
     return { success: true };
   }

   // Dedupe em-flight: múltiplos triggers reusam a mesma Promise.
   const existing = inFlight.get(user.id);
   if (existing) return existing;

   const promise = (async (): Promise<BootstrapResult> => {
     const traceId = Math.random().toString(36).substring(7);
     const maxAttempts = 3;
     let lastErr: any = null;

     for (let attempt = 1; attempt <= maxAttempts; attempt++) {
       try {
         const result = await runBootstrapInternal(user, traceId, attempt);
         succeeded.add(user.id);
         return result;
       } catch (err: any) {
         lastErr = err;
         console.warn(`[Bootstrap] Attempt ${attempt}/${maxAttempts} failed for ${user.id}:`, err?.message);
         if (attempt < maxAttempts) {
           const delay = 400 * Math.pow(2, attempt - 1); // 400ms, 800ms
           await new Promise(r => setTimeout(r, delay));
         }
       }
     }

     console.error(`[Bootstrap] All ${maxAttempts} attempts failed for ${user.id}:`, lastErr);
     return {
       success: false,
       error: lastErr?.message || lastErr?.details || "Erro desconhecido no bootstrap"
     };
   })();

   inFlight.set(user.id, promise);
   try {
     return await promise;
   } finally {
     inFlight.delete(user.id);
   }
 }

 /** Reseta cache de sucesso (para testes ou logout). */
 export function resetBootstrapCache(userId?: string) {
   if (userId) {
     succeeded.delete(userId);
     inFlight.delete(userId);
   } else {
     succeeded.clear();
     inFlight.clear();
   }
 }