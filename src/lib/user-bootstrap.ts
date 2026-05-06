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
      const marketingDefaults = {
        niche: "Marketing",
        niche_category: "Marketing",
        niche_custom: null,
         persona: "Empreendedores e empresários de alto nível que buscam escala, liberdade e autoridade inquestionável no digital.",
         visual_aesthetic: "Alto impacto, tons escuros e contrastantes, iluminação dramática (chiaroscuro), texturas premium (mármore, metal, couro), tipografia bold e composição assertiva.",
         editorial_pillars: ["Autoridade", "Estilo de Vida", "Negócios", "Mentalidade", "Vendas"],
        core_offer: "Presença digital, posicionamento, autoridade e geração de demanda para negócios locais e empresas de serviços",
        target_audience: "empresas locais, negócios de serviços, profissionais autônomos, clínicas, escritórios, comércios e pequenas empresas que precisam melhorar presença digital e conversão",
         communication_tone: "consultivo, estratégico e claro",
        services_list: [
          "Marketing Digital", "Presença Digital", "Site Profissional", "Identidade Visual", 
          "Tráfego Pago", "Google Ads", "Meta Ads", "Social Media", "Google Meu Negócio", 
          "SEO Local", "Landing Page", "Funil de Conversão", "Captação de Leads", "CRM", 
          "Automação de Marketing", "Autoridade de Marca", "Reposicionamento Digital", 
          "Diagnóstico de Presença Online", "Melhoria de Conversão", "Conteúdo Estratégico"
        ],
        monitored_keywords: [
          "presença digital", "marketing digital", "site profissional", "site desatualizado", 
          "site lento", "site que não converte", "site fraco", "landing page", "página de vendas", 
          "funil de vendas", "captação de leads", "geração de leads", "baixa conversão", 
          "taxa de conversão", "google ads", "meta ads", "tráfego pago", "custo por lead", 
          "campanha que não converte", "google meu negócio", "perfil sem avaliações", 
          "perfil sem autoridade", "redes sociais desorganizadas", "instagram profissional", 
          "bio fraca", "marca fraca", "identidade visual fraca", "autoridade digital", 
          "posicionamento digital", "seo local", "busca local", "empresa sem site", 
          "empresa invisível no google", "negócio sem presença online", "automação de marketing", 
          "crm comercial", "crm para leads", "follow-up comercial", "whatsapp comercial", 
          "jornada do cliente", "conteúdo estratégico", "conteúdo que vende", "reels para negócio", 
          "carrossel de autoridade", "anúncio de conversão", "captação no instagram", 
          "otimização de perfil", "prova social", "oferta digital", "diagnóstico digital"
        ],
        excluded_keywords: [
          "serasa", "spc", "score de crédito", "nome limpo", "recuperação de crédito", 
          "renegociação de dívida", "quitação de dívida", "reabilitação de crédito", 
          "sisbajud", "bloqueio judicial", "penhora", "malha fina", "receita federal", 
          "holding familiar", "direito bancário", "superendividamento", "negativação", 
          "cobrança judicial", "juros abusivos", "execução fiscal"
        ],
        preferred_sources: [
          "google_news", "youtube", "reddit", "wikimedia", "blogs_marketing", 
          "blogs_tecnologia", "blogs_seo", "blogs_ads", "blogs_social_media"
        ],
        custom_sources: [
          "searchengineland.com", "searchenginejournal.com", "ahrefs.com", "semrush.com", 
          "neilpatel.com", "hubspot.com", "blog.hubspot.com", "buffer.com", "hootsuite.com", 
          "socialmediaexaminer.com", "later.com", "sproutsocial.com", "wordstream.com", 
          "moz.com", "backlinko.com", "google.blog", "developers.google.com", 
          "support.google.com", "business.google.com", "meta.com", "forbusiness.meta.com"
        ],
        content_angles: [
          "empresa invisível no digital", "site ruim derrubando conversão", 
          "identidade visual fraca reduzindo autoridade", "instagram desorganizado afastando clientes", 
          "perfil sem posicionamento claro", "tráfego pago sem estrutura desperdiçando verba", 
          "falta de landing page para captar leads", "google meu negócio mal otimizado", 
          "falta de prova social", "falta de automação comercial", "crm inexistente ou mal usado", 
          "follow-up fraco perdendo vendas", "conteúdo sem estratégia", 
          "negócio local sem presença forte no google", "empresa com marca confusa", 
          "baixa percepção de valor", "ausência de autoridade digital", "falta de funil", 
          "campanhas sem conversão", "canal digital sem consistência"
        ],
        diagnostic_queries: [
          "site desatualizado impacto nas vendas", "empresa sem presença digital perde clientes", 
          "google meu negócio otimização negócios locais", "instagram profissional para empresas locais", 
          "baixa conversão em landing page", "erro comum em tráfego pago para negócios locais", 
          "como melhorar autoridade digital", "identidade visual fraca impacto na marca", 
          "site lento prejudica conversão", "negócio local sem google meu negócio", 
          "como captar leads com landing page", "empresa de serviços sem site profissional", 
          "campanha google ads sem conversão", "meta ads baixa performance pequenas empresas", 
          "crm e automação para negócios de serviços", "conteúdo estratégico para autoridade de marca", 
          "seo local para pequenas empresas", "presença digital fraca sinais e oportunidades", 
          "redes sociais desorganizadas impacto comercial", "posicionamento digital para empresas locais"
        ],
        trend_queries: [
          "marketing digital tendências", "seo local tendências", "google ads mudanças", 
          "meta ads mudanças", "google meu negócio novidades", "instagram para negócios tendências", 
          "captação de leads tendências", "crm automação tendências", "landing page conversão tendências", 
          "conteúdo de autoridade tendências", "presença digital empresas locais tendências", 
          "busca local google tendências", "anúncios para negócios locais tendências", 
          "identidade visual branding tendências", "site profissional tendências"
        ],
        competitor_terms: [
          "agência de marketing digital", "gestão de tráfego", "criação de site", 
          "landing page", "seo local", "social media", "identidade visual", 
          "consultoria de marketing", "automação comercial", "crm para pequenas empresas"
        ],
        template_topics: [
          "erro de presença digital", "sinal de site fraco", "sinal de marca fraca", 
          "baixa conversão", "falta de autoridade", "empresa invisível no google", 
          "instagram que não vende", "google meu negócio mal configurado", 
          "tráfego pago sem estrutura", "landing page que não converte", "crm ausente", 
          "automação comercial fraca"
        ],
        cta_suggestions: [
          "Solicite um diagnóstico", "Descubra onde sua presença digital está fraca", 
          "Veja como melhorar sua autoridade online", "Receba uma análise do seu perfil", 
          "Entenda por que seu site não converte", "Mapeie os gargalos do seu funil", 
          "Peça uma avaliação da sua presença digital", "Fale com um especialista"
        ]
      };

      const contentDefaults: Partial<Database["public"]["Tables"]["user_content_profile"]["Insert"]> = {
        user_id: user.id,
        company_name: profileRow?.display_name || "Meu Negócio",
        ...marketingDefaults,
        profile_status: 'pending_review',
        profile_source: 'bootstrap',
        profile_completeness: 0,
         pending_fields: [...CRITICAL_FIELDS],
         confirmed_fields: [],
         is_adapted: false,
         short_description: `Serviços especializados em ${marketingDefaults.niche}.`,
        primary_cta: marketingDefaults.cta_suggestions[0],
        updated_at: new Date().toISOString()
      };

      // Tenta buscar primeiro para evitar upsert com cache de schema desatualizado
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
          origin: "bootstrapUserProfile:content_profile_initial_check"
        }, { required: false }),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error("Timeout: content_profile_initial_check")), 15000)
        )
      ]);

      if (!contentRow) {
        console.log(`[Bootstrap:${traceId}] Creating new content profile for ${user.id}`);
        const contentQuery = supabase
          .from("user_content_profile")
          .insert(contentDefaults as any)
          .select("*")
          .maybeSingle();

        contentRow = await Promise.race([
          handleSingleQuery<Database["public"]["Tables"]["user_content_profile"]["Row"]>(contentQuery, {
            table: "user_content_profile",
            operation: "insert",
            filter: `user_id=${user.id}`,
            origin: "bootstrapUserProfile:content_profile_insert"
          }, { required: false }),
          new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error("Timeout: content_profile_insert")), 15000)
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