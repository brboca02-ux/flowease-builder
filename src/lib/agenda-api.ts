 /**
  * Unified hook for all trends sources.
  * Ensures semantic synchronization across different UI modules.
  */
 export function useTrends() {
   const signals = useTrendingTermSignals();
   const vitrine = useTrendItems();
   const news = useViralNews();
   const profile = useContentProfile();
 
   const refreshAll = useCallback(async (force = true) => {
     const promises = [
       signals.refresh(force),
       vitrine.refetch(),
       news.refetch()
     ];
     await Promise.all(promises);
   }, [signals, vitrine, news]);
 
   return {
     signals,
     vitrine,
     news,
     profile,
     refreshAll,
     isLoading: signals.isLoading || vitrine.isLoading || news.isLoading,
     isRefetching: signals.isRefetching || vitrine.isRefetching || news.isRefetching
   };
 }
 
 export function useTrendAuditLogs() {
   const { user } = useAuth();
   return useQuery({
     queryKey: ["trend-audit-logs", user?.id],
     queryFn: async () => {
       if (!user?.id) return [];
       const { TrendAuditService } = await import("@/services/trends/TrendAuditService");
       return await TrendAuditService.getLogs(user.id);
     },
     enabled: !!user?.id,
   });
 }
 
 import { buildGenerationContext, type GenerationContext } from "./generation-context";
 
 /**
  * Hook de alto nível para acessar o contexto de geração unificado.
  */
 export function useGenerationContext(): GenerationContext {
   const { data: profile } = useContentProfile();
   return buildGenerationContext(profile);
 }
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, useRef, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { handleSingleQuery } from "./supabase-utils";
import { useAuth } from "@/lib/auth";
import type { Database } from "@/integrations/supabase/types";

export type Post = Database["public"]["Tables"]["instagram_posts"]["Row"];
export type PostInsert = Database["public"]["Tables"]["instagram_posts"]["Insert"];
export type PostUpdate = Database["public"]["Tables"]["instagram_posts"]["Update"];
export type PostStatus = Database["public"]["Enums"]["post_status"];
export type PostType = Database["public"]["Enums"]["post_type"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
  export type ContentProfile = Database["public"]["Tables"]["user_content_profile"]["Row"];
  import { getProfileFingerprint, calculateCompleteness } from "./profile-utils";
  export type ProfileAuditLog = Database["public"]["Tables"]["profile_audit_log"]["Row"];
 export function useProfileAuditLog() {
   const { user } = useAuth();
   return useQuery({
     queryKey: ["profile-audit-log", user?.id],
     queryFn: async () => {
       if (!user?.id) return [];
       const { data, error } = await supabase
         .from("profile_audit_log")
         .select("*")
         .eq("user_id", user.id)
         .order("created_at", { ascending: false })
         .limit(50);
       if (error) throw error;
       return data as ProfileAuditLog[];
     },
     enabled: !!user?.id,
   });
 }
 
export type Template = Database["public"]["Tables"]["post_templates"]["Row"];
export type PostEvent = Database["public"]["Tables"]["post_events"]["Row"];
export type HashtagPerf = Database["public"]["Tables"]["hashtag_performance"]["Row"];
export type AutoPilotConfig = Database["public"]["Tables"]["auto_pilot_config"]["Row"];
export type AutoPilotConfigInsert = Database["public"]["Tables"]["auto_pilot_config"]["Insert"];
export type AutoPilotConfigUpdate = Database["public"]["Tables"]["auto_pilot_config"]["Update"];
/**
 * Row tipada com status canônico. O banco aplica CHECK constraint
 * para limitar aos valores de AutopilotRunStatus — ver /lib/autopilot-status.ts.
 */
export type AutopilotRun = Omit<
  Database["public"]["Tables"]["autopilot_runs"]["Row"],
  "status"
> & { status: import("./autopilot-status").AutopilotRunStatus };
export type TrendItem = Database["public"]["Tables"]["trend_items"]["Row"];
export type PostSeries = Database["public"]["Tables"]["post_series"]["Row"];
export type PostSeriesInsert = Database["public"]["Tables"]["post_series"]["Insert"];
export type PostSeriesUpdate = Database["public"]["Tables"]["post_series"]["Update"];
export type ContentCategory = "educational" | "engagement" | "inspirational" | "sales";

export const CATEGORY_META: Record<ContentCategory, { label: string; color: string; emoji: string }> = {
  // NOTE: `emoji` é mantido como string para não quebrar consumidores
  // (category-chips, ModelosNavigation, QueueCard). Migrar para ícones
  // lucide deve ser feito em PR separado tocando esses 4+ componentes.
  educational: { label: "Educativo", color: "#3B82F6", emoji: "📘" },
  engagement: { label: "Engajamento", color: "#10B981", emoji: "💬" },
  inspirational: { label: "Inspiracional", color: "#8B5CF6", emoji: "✨" },
  sales: { label: "Venda / CTA", color: "#EF4444", emoji: "🎯" },
};

// =================== Posts ===================

export function usePostsRange(start: string, end: string) {
  return useQuery({
    queryKey: ["posts", "range", start, end],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("*")
        .gte("scheduled_at", start)
        .lte("scheduled_at", end)
        .order("scheduled_at", { ascending: true });
      if (error) throw error;
      return data as Post[];
    },
  });
}

/** @deprecated Use useRevisaoHumanaStore para rascunhos integrados ao Acelera IA */
export function useDrafts() {
  return useQuery({
    queryKey: ["posts", "drafts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("*")
        .eq("status", "draft")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Post[];
    },
  });
}

export function useTodayPosts(tz: string) {
  return useQuery({
    queryKey: ["posts", "today", tz],
    queryFn: async () => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const end = new Date();
      end.setHours(23, 59, 59, 999);
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("*")
        .gte("scheduled_at", start.toISOString())
        .lte("scheduled_at", end.toISOString())
        .order("scheduled_at", { ascending: true });
      if (error) throw error;
      return data as Post[];
    },
  });
}

export function useUpcomingQueue(limit = 10) {
  return useQuery({
    queryKey: ["posts", "queue", limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("*")
        .in("status", ["scheduled", "publishing", "sent_to_buffer", "awaiting_confirmation"])
        .gte("scheduled_at", new Date().toISOString())
        .order("scheduled_at", { ascending: true })
        .limit(limit);
      if (error) throw error;
      return data as Post[];
    },
    refetchInterval: 30_000,
  });
}

export function useErrorPosts() {
  return useQuery({
    queryKey: ["posts", "errors"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("*")
        .in("status", ["error", "unknown"])
        .order("updated_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data as Post[];
    },
  });
}

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Omit<PostInsert, "user_id">) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const query = supabase
        .from("instagram_posts")
        .insert({ ...input, user_id: auth.user.id })
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<Post>(query, {
        table: "instagram_posts",
        operation: "insert",
        origin: "useCreatePost"
      });

      if (data) {
        await supabase.from("post_events").insert({
          post_id: data.id,
          user_id: auth.user.id,
          event_type: "created",
          payload: { source: "ui" },
        });
      }

      return data as Post;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useUpdatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: PostUpdate }) => {
      const query = supabase
        .from("instagram_posts")
        .update(patch)
        .eq("id", id)
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery(query, {
        table: "instagram_posts",
        operation: "update",
        filter: `id=${id}`,
        origin: "useUpdatePost"
      });

      return data as Post;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("instagram_posts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useDuplicatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ source, scheduledAt }: { source: Post; scheduledAt?: string }) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const insert: PostInsert = {
        user_id: auth.user.id,
        title: source.title ? `${source.title} (cópia)` : null,
        caption: source.caption,
        media_url: source.media_url,
        media_type: source.media_type,
        hashtags: source.hashtags,
        post_type: source.post_type,
        scheduled_at: scheduledAt ?? null,
        timezone: source.timezone,
        status: "draft",
        quality_score: source.quality_score,
      };
      const query = supabase
        .from("instagram_posts")
        .insert(insert)
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<Post>(query, {
        table: "instagram_posts",
        operation: "insert",
        origin: "useDuplicatePost"
      });

      if (data) {
        await supabase.from("post_events").insert({
          post_id: data.id,
          user_id: auth.user.id,
          event_type: "duplicated",
          payload: { from_post_id: source.id },
        });
      }

      return data as Post;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

// =================== Profile ===================

export function useAllPostsCount() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["posts", "count", user?.id],
    queryFn: async () => {
      if (!user?.id) return 0;
      const { count, error } = await supabase
        .from("instagram_posts")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id);
      if (error) throw error;
      return count || 0;
    },
    enabled: !!user?.id,
  });
}

export function useProfile() {
  const { user, isAnonymous } = useAuth();
  return useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      if (isAnonymous) {
        // Retorna um perfil mockado ou vazio para anônimos
        return {
          user_id: user.id,
          display_name: "Visitante",
          buffer_connected: false,
          auto_pilot_enabled: false,
        } as Profile;
      }
      const query = supabase
        .from("profiles")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      return await handleSingleQuery<Profile>(query, {
        table: "profiles",
        operation: "select",
        filter: `user_id=${user.id}`,
        origin: "useProfile"
      }, { required: false });
    },
    enabled: !!user,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Profile>) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const query = supabase
        .from("profiles")
        .update(patch)
        .eq("user_id", auth.user.id)
        .select("*")
        .limit(1)
        .maybeSingle();

      const data = await handleSingleQuery(query, {
        table: "profiles",
        operation: "update",
        filter: `user_id=${auth.user.id}`,
        origin: "useUpdateProfile"
      });

      return data as Profile;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useContentProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["content-profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      
      const query = supabase
        .from("user_content_profile")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();
      
      return await handleSingleQuery<ContentProfile>(query, {
        table: "user_content_profile",
        operation: "select",
        filter: `user_id=${user.id}`,
        origin: "useContentProfile"
      }, { required: false });
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
  });
}

  /**
   * Hook para atualizar o perfil de conteúdo do usuário via RPC blindado no backend.
   * Isso garante que a validação, completude e o estado de adaptação sejam calculados
   * exclusivamente pelo banco de dados, atuando como fonte única de verdade.
   */
  export function useUpsertContentProfile() {
    const qc = useQueryClient();
    return useMutation({
      mutationFn: async (patch: Partial<ContentProfile>) => {
        // Usamos RPC para garantir blindagem total no backend
        const { data, error } = await supabase.rpc('validate_and_upsert_content_profile', {
          profile_patch: patch
        });

        if (error) {
          console.error("[RPC Error] validate_and_upsert_content_profile:", error);
          throw error;
        }
        return data as ContentProfile;
      },
       onSuccess: () => {
         qc.invalidateQueries({ queryKey: ["content-profile"] });
         qc.invalidateQueries({ queryKey: ["trend-vitrine"] });
         qc.invalidateQueries({ queryKey: ["trend-signals"] });
         qc.invalidateQueries({ queryKey: ["post-templates"] });
       },
    });
  }

// =================== Templates ===================

export function useTemplates() {
  return useQuery({
    queryKey: ["templates"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("post_templates")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Template[];
    },
  });
}

export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; caption_template: string; hashtags: string[]; post_type: PostType }) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const query = supabase
        .from("post_templates")
        .insert({ ...input, user_id: auth.user.id })
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<Template>(query, {
        table: "post_templates",
        operation: "insert",
        origin: "useCreateTemplate"
      });

      return data as Template;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("post_templates").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
}

// =================== Events ===================

export function usePostEvents(postId: string | null) {
  return useQuery({
    queryKey: ["post-events", postId],
    queryFn: async () => {
      if (!postId) return [];
      const { data, error } = await supabase
        .from("post_events")
        .select("*")
        .eq("post_id", postId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as PostEvent[];
    },
    enabled: !!postId,
  });
}

// =================== Hashtag performance ===================

export function useHashtagPerformance() {
  return useQuery({
    queryKey: ["hashtag-perf"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("hashtag_performance")
        .select("*")
        .order("last_used_at", { ascending: false, nullsFirst: false });
      if (error) throw error;
      return data as HashtagPerf[];
    },
  });
}

// =================== Realtime ===================

/**
 * Hook unificado de sincronização realtime para toda a área /agenda/*.
 * Escuta mudanças em todas as tabelas críticas e invalida as queries
 * correspondentes para que mudanças em outras abas/dispositivos/serviços
 * externos (Make.com, autopilot cron) apareçam sem precisar atualizar a página.
 *
 * Use UMA VEZ no layout pai (agenda.tsx). Substitui useRealtimePosts e o
 * canal interno de usePendingApproval.
 */
export function useGlobalRealtimeSync() {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel("agenda-global-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "instagram_posts" },
        () => {
          qc.invalidateQueries({ queryKey: ["posts"] });
          qc.invalidateQueries({ queryKey: ["pending-approval"] });
          qc.invalidateQueries({ queryKey: ["pending-approval-count"] });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => qc.invalidateQueries({ queryKey: ["profile"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "auto_pilot_config" },
        () => qc.invalidateQueries({ queryKey: ["autopilot-config"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "user_content_profile" },
        () => qc.invalidateQueries({ queryKey: ["content-profile"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "autopilot_runs" },
        () => qc.invalidateQueries({ queryKey: ["autopilot-runs"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "post_templates" },
        () => qc.invalidateQueries({ queryKey: ["templates"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "hashtag_performance" },
        () => qc.invalidateQueries({ queryKey: ["hashtag-perf"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trend_items" },
        () => qc.invalidateQueries({ queryKey: ["trend-items"] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "post_series" },
        () => qc.invalidateQueries({ queryKey: ["series"] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);
}

/**
 * @deprecated Use useGlobalRealtimeSync no layout /agenda em vez disso.
 * Mantido por compatibilidade — apenas faz invalidate de posts.
 */
export function useRealtimePosts() {
  const qc = useQueryClient();
  useEffect(() => {
    const channel = supabase
      .channel("posts-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "instagram_posts" },
        () => qc.invalidateQueries({ queryKey: ["posts"] }),
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [qc]);
}

// =================== Infra status (Make.com) ===================

export interface MakeStatusInfo {
  connected: boolean;
  last_callback_at: string | null;
  last_status: "success" | "error" | "unknown" | null;
  last_error: string | null;
}

export interface CaptureStatusInfo {
  connected: boolean;
  last_received_at: string | null;
  items_24h: number;
}

export interface InfraStatusResponse {
  make: MakeStatusInfo;
  capture?: CaptureStatusInfo;
}

// =================== Trend Hub ===================

export function useTrendItems() {
  const { data: contentProfile } = useContentProfile();
  const fingerprint = getProfileFingerprint(contentProfile);
  
  return useQuery<TrendItem[]>({
    queryKey: ["trend-items", fingerprint],
    queryFn: async () => {
      console.log("[QA-Trends] Refreshing trend-items for fingerprint:", fingerprint);
      let query = supabase
        .from("trend_items")
        .select("*")
        .gte("expires_at", new Date().toISOString());

      // Semantic isolation: filter by user niche category or global items
      if (contentProfile?.niche_category && contentProfile.niche_category !== 'geral') {
        query = query.or(`niche_category.eq.${contentProfile.niche_category},niche_category.is.null`);
      }

      const { data, error } = await query
        .order("dopamine_score", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(60);

      if (error) throw error;
      return (data ?? []) as TrendItem[];
    },
    staleTime: 15_000,
  });
}

// =================== Deterministic Scraper ===================

export interface DeterministicScrapeData {
  success: boolean;
  code?: string;
  userMessage?: string;
  suggestedFix?: string;
  sourceUrl?: string;
  extractedAt?: string;
  businessName?: string;
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  h1Principal?: string;
  emails?: string[];
  phones?: string[];
  whatsappLinks?: string[];
  socialLinks?: Record<string, string[]>;
  possibleAddress?: string | null;
  rawTextPreview?: string;
  confidence?: number;
  warnings?: string[];
}

export function useDeterministicScrape() {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<DeterministicScrapeData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const scrape = async (url?: string, rawText?: string) => {
    setLoading(true);
    setError(null);
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;

      const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/deterministic-scrape`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
        },
        body: JSON.stringify({ url, rawText }),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Erro ao realizar raspagem.");
      }

      setData(result);
      if (!result.success) {
        setError(result.userMessage || "Não foi possível acessar esta página.");
      }
      return result as DeterministicScrapeData;
    } catch (err) {
      const msg = (err as Error).message;
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setData(null);
    setError(null);
    setLoading(false);
  };

  return { scrape, loading, data, error, reset };
}

// =================== Trend Scraper (SSE pipeline) ===================


 export type ScrapeStage =
   | "idle"
   | "fetching"
   | "extracting"
   | "analyzing"
   | "generating"
   | "done"
   | "error"
   | "importing"
   | "resuming";

export interface TagAnalysis {
  tag: string;
  confidence: number;
  evidence: string;
}

export interface ExtractedInfo {
  titulo?: string;
  resumo?: string;
  tema?: string;
  categoria?: string;
  data_publicacao?: string;
  fonte?: string;
  url?: string;
  entidades?: string[];
  estatisticas?: string[];
  destaque?: string;
  confianca_extracao?: number;
  dores_detectadas?: string[];
  tags_analisadas?: TagAnalysis[];
  risco_se_pagar_banco_direto?: string;
}

export type DsvEmotion =
  | "medo"
  | "urgência"
  | "esperança"
  | "indignação"
  | "alívio";

export interface DsvInsight {
  fato: string;
  dor_relacionada: string;
  por_que_dsv_antes: string;
  gatilho_emocional: DsvEmotion;
}

export interface KeywordIntel {
  alvo: string[];
  matched: string[];
  hits: Record<string, number>;
  dor_dominante: string | null;
}

export interface AnalysisInfo {
  palavras_chave?: string[];
  angulo?: "medo" | "urgência" | "oportunidade" | "educativo" | "alerta" | "polêmico";
  nivel_consciencia?: "inconsciente" | "consciente_problema" | "consciente_solucao" | "consciente_produto" | "totalmente_consciente";
  nivel_viral?: "baixo" | "médio" | "alto";
  publico_ideal?: string;
  insight?: string;
  emocao_predominante?: "medo" | "desejo" | "urgência" | "curiosidade";
  ideias_de_conteudo?: string[];
  insights_dsv?: DsvInsight[];
}

export interface GeneratedTitle {
  estilo: string;
  texto: string;
  keyword_usada?: string;
}

export interface GenerationInfo {
  titulos_gerados?: GeneratedTitle[];
  template_escolhido?: "educar" | "inspirar" | "entreter" | "convencer" | "anunciar";
  rascunho_post?: string;
}

export interface ScrapeState {
  stage: ScrapeStage;
  fromCache: boolean;
  confianca: number;
  fonteExtracao: "html_full" | "og_meta" | "ia_blind" | "raw_text" | "cache" | "";
  extracted: ExtractedInfo | null;
  analysis: AnalysisInfo | null;
  generation: GenerationInfo | null;
  keywordIntel: KeywordIntel | null;
  trendId: string | null;
  error: string | null;
}

const initialScrapeState: ScrapeState = {
  stage: "idle",
  fromCache: false,
  confianca: 0,
  fonteExtracao: "",
  extracted: null,
  analysis: null,
  generation: null,
  keywordIntel: null,
  trendId: null,
  error: null,
};

export function useScrapeTrend() {
  const [state, setState] = useState<ScrapeState>(initialScrapeState);
  const ctrlRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    ctrlRef.current?.abort();
    setState(initialScrapeState);
  }, []);

  const start = useCallback(
    async (input: {
      url?: string;
      rawText?: string;
      template?: GenerationInfo["template_escolhido"];
      idioma?: string;
      force?: boolean;
      keywords_alvo?: string[];
    }) => {
      ctrlRef.current?.abort();
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      setState({ ...initialScrapeState, stage: "fetching" });

      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) throw new Error("Não autenticado");

        const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/scrape-trend`;
        const resp = await fetch(url, {
          method: "POST",
          signal: ctrl.signal,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
          },
          body: JSON.stringify(input),
        });

        if (!resp.ok || !resp.body) {
          let msg = `Erro HTTP ${resp.status}`;
          try {
            const j = await resp.json();
            msg = j.error || j.message || msg;
          } catch {
            // ignore
          }
          setState((s) => ({ ...s, stage: "error", error: msg }));
          return;
        }

        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sepIdx: number;
          while ((sepIdx = buffer.indexOf("\n\n")) !== -1) {
            const block = buffer.slice(0, sepIdx);
            buffer = buffer.slice(sepIdx + 2);
            const lines = block.split("\n");
            let event = "message";
            let dataStr = "";
            for (const line of lines) {
              if (line.startsWith("event: ")) event = line.slice(7).trim();
              else if (line.startsWith("data: ")) dataStr += line.slice(6);
            }
            if (!dataStr) continue;
            let payload: Record<string, unknown> = {};
            try {
              payload = JSON.parse(dataStr);
            } catch {
              continue;
            }

            if (event === "stage:fetched") {
              setState((s) => ({
                ...s,
                stage: "extracting",
                confianca: Number(payload.confianca ?? 0),
                fonteExtracao: (payload.fonte_extracao as ScrapeState["fonteExtracao"]) ?? "",
                fromCache: Boolean(payload.from_cache),
                keywordIntel:
                  (payload.keyword_intel as KeywordIntel | undefined) ?? s.keywordIntel,
              }));
            } else if (event === "stage:extracted") {
              setState((s) => ({
                ...s,
                stage: "analyzing",
                extracted: payload as ExtractedInfo,
                confianca:
                  typeof payload.confianca_extracao === "number"
                    ? Math.max(s.confianca, payload.confianca_extracao as number)
                    : s.confianca,
              }));
            } else if (event === "stage:analyzed") {
              setState((s) => ({ ...s, stage: "generating", analysis: payload as AnalysisInfo }));
            } else if (event === "stage:generated") {
              setState((s) => ({ ...s, generation: payload as GenerationInfo }));
            } else if (event === "done") {
              setState((s) => ({
                ...s,
                stage: "done",
                trendId: (payload.trend_id as string) ?? null,
                fromCache: Boolean(payload.from_cache),
                keywordIntel:
                  (payload.keyword_intel as KeywordIntel | undefined) ?? s.keywordIntel,
              }));
            } else if (event === "error") {
              setState((s) => ({
                ...s,
                stage: "error",
                error: (payload.message as string) ?? "Erro inesperado",
              }));
            }
          }
        }
      } catch (err) {
        if ((err as Error).name === "AbortError") return;
        setState((s) => ({
          ...s,
          stage: "error",
          error: (err as Error).message ?? "Erro inesperado",
        }));
      }
    },
    [],
  );

  const cancel = useCallback(() => {
    ctrlRef.current?.abort();
  }, []);

  // Allow local edits to extracted/analysis fields before save/regenerate
  const updateExtracted = useCallback((patch: Partial<ExtractedInfo>) => {
    setState((s) => ({ ...s, extracted: { ...(s.extracted ?? {}), ...patch } }));
  }, []);
  const updateAnalysis = useCallback((patch: Partial<AnalysisInfo>) => {
    setState((s) => ({ ...s, analysis: { ...(s.analysis ?? {}), ...patch } }));
  }, []);
  const updateGeneration = useCallback((patch: Partial<GenerationInfo>) => {
    setState((s) => ({ ...s, generation: { ...(s.generation ?? {}), ...patch } }));
  }, []);

  return { state, start, cancel, reset, updateExtracted, updateAnalysis, updateGeneration };
}

export type RegenerateDraftResult = 
  | { success: true; data: { generation: GenerationInfo; extracted: ExtractedInfo; analysis: AnalysisInfo } }
  | { 
      success: false; 
      errorType: "rate_limited" | "payment_required" | "provider_error" | "network_error" | "unknown";
      message: string;
      retryAfterSeconds?: number;
      fallbackAvailable: boolean;
    };

export function useRegenerateDraft() {
  return useMutation({
    mutationFn: async (input: {
      trend_id: string;
      template: NonNullable<GenerationInfo["template_escolhido"]>;
      edits?: { titulo?: string; resumo?: string; palavras_chave?: string[] };
      idioma?: string;
    }): Promise<RegenerateDraftResult> => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) return { 
          success: false, 
          errorType: "unknown", 
          message: "Não autenticado", 
          fallbackAvailable: true 
        };

        const r = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/regenerate-draft`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
              apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
            },
            body: JSON.stringify(input),
          },
        );

        let data: any = null;
        try {
          data = await r.json();
        } catch {
          data = null;
        }

        if (!r.ok) {
          const errorType = r.status === 429 ? "rate_limited" : r.status === 402 ? "payment_required" : "provider_error";
          const friendly =
            r.status === 429
              ? "Limite temporário da IA atingido. Tente novamente em instantes ou continue editando manualmente."
              : r.status === 402
                ? "Provedor de IA indisponível por crédito. Continue editando manualmente."
                : data?.message || "Falha ao regenerar. Tente novamente.";
          
          return {
            success: false,
            errorType,
            message: friendly,
            retryAfterSeconds: data?.retryAfterSeconds,
            fallbackAvailable: true
          };
        }
        return { success: true, data };
      } catch (e) {
        return { 
          success: false, 
          errorType: "network_error", 
          message: (e as Error).message || "Erro de conexão", 
          fallbackAvailable: true 
        };
      }
    },
    retry: false,
  });
}

export type TitleStyle = "viral" | "autoridade" | "alerta" | "oportunidade" | "direto";

export interface TitleDraft {
  titulo: string;
  estilo: TitleStyle;
  rascunho: {
    hook: string;
    contexto: string;
    desenvolvimento: string;
    insight: string;
    cta: string;
  };
  post_completo: string;
}

export function useGenerateTitleDraft() {
  return useMutation({
    mutationFn: async (input: {
      trend_id: string;
      titulo: string;
      estilo: TitleStyle;
      template?: NonNullable<GenerationInfo["template_escolhido"]>;
      idioma?: string;
    }) => {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("Não autenticado");
      const r = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/generate-title-draft`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "",
          },
          body: JSON.stringify(input),
        },
      );
      const data = await r.json();
      if (!r.ok) throw new Error(data?.message || "Falha ao gerar rascunho");
      return data as { draft: TitleDraft };
    },
  });
}

export function useConsumeTrend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ trendId, postId }: { trendId: string; postId: string }) => {
      const { error } = await supabase
        .from("trend_items")
        .update({
          consumed: true,
          consumed_post_id: postId,
          consumed_at: new Date().toISOString(),
        })
        .eq("id", trendId);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["trend-items"] });
    },
  });
}

/**
 * Status da infraestrutura externa (Make.com).
 * Como o callback do Make é HTTP (não muda tabela observável diretamente),
 * mantemos polling — mas com TanStack Query para cache compartilhado entre
 * componentes (uma única requisição) e refetch ao focar a aba.
 */
export function useInfraStatus() {
  return useQuery<InfraStatusResponse>({
    queryKey: ["infra-status"],
    queryFn: async () => {
      const r = await fetch("/api/public/hooks/infra-status");
      if (!r.ok) throw new Error("infra-status http " + r.status);
      return (await r.json()) as InfraStatusResponse;
    },
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });
}

// =================== Server endpoint helpers ===================

interface InvokeOptions {
  path: string;
  body?: unknown;
}

export async function callServer<T = unknown>({ path, body }: InvokeOptions): Promise<T> {
  const { data: sess } = await supabase.auth.getSession();
  const token = sess.session?.access_token;
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  });
  const ct = res.headers.get("content-type") ?? "";
  // If the server returned HTML, the route probably doesn't exist (SPA fallback served index.html).
  if (ct.includes("text/html")) {
    throw new Error(`Endpoint ${path} não encontrado (servidor devolveu HTML).`);
  }
  const payload = ct.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const msg =
      typeof payload === "string"
        ? payload
        : ((payload as { error?: string }).error ?? `HTTP ${res.status}`);
    throw new Error(msg);
  }
  return payload as T;
}

// =================== Auto Pilot Config ===================

export function useAutoPilotConfig() {
  return useQuery({
    queryKey: ["autopilot-config"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const query = supabase
        .from("auto_pilot_config")
        .select("*")
        .eq("user_id", auth.user.id)
        .maybeSingle();

      return await handleSingleQuery<AutoPilotConfig>(query, {
        table: "auto_pilot_config",
        operation: "select",
        filter: `user_id=${auth.user.id}`,
        origin: "useAutoPilotConfig"
      }, { required: false });
    },
  });
}

export function useUpdateAutoPilotConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: AutoPilotConfigUpdate) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      // upsert by user_id
      const query = supabase
        .from("auto_pilot_config")
        .upsert({ ...patch, user_id: auth.user.id } as AutoPilotConfigInsert, { onConflict: "user_id" })
        .select("*")
        .limit(1)
        .maybeSingle();

      const data = await handleSingleQuery(query, {
        table: "auto_pilot_config",
        operation: "upsert",
        filter: `user_id=${auth.user.id}`,
        origin: "useUpdateAutoPilotConfig"
      });

      return data as AutoPilotConfig;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["autopilot-config"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useAutopilotRuns(limit = 7) {
  return useQuery({
    queryKey: ["autopilot-runs", limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("autopilot_runs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data as AutopilotRun[];
    },
    refetchInterval: 30_000,
  });
}

export function useGenerateNow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const { data, error } = await supabase.functions.invoke("auto-pilot-generate", {
        body: { user_id: auth.user.id, triggered_by: "manual" },
      });
      
      // Tratamento amigável para Rate Limit / Créditos esgotados
      if (error) {
        const errMsg = String(error.message || "");
        const errData = (data as any) || {};
        
        if (errMsg.includes("429") || errData.error === "RATE_LIMIT") {
          throw new Error("Limite de uso da IA atingido. Aguarde alguns minutos ou recarregue créditos no painel Lovable Cloud.");
        }
        if (errMsg.includes("402") || errData.error === "PAYMENT_REQUIRED") {
          throw new Error("Créditos da IA esgotados. Adicione créditos em Settings > Workspace > Usage.");
        }
        throw new Error(errMsg || "Falha ao gerar posts. Tente novamente em instantes.");
      }
      
      return data as { ok: boolean; posts_generated: number; generation_mode?: "ai" | "local_fallback"; warning?: string | null };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["autopilot-runs"] });
    },
  });
}

// =================== Site Analysis ===================

 export interface AnalyzeSiteResult {
   company_name?: string | null;
   niche: string | null;
   voice_tone: string | null;
   target_audience: string | null;
   signature_phrases: string[];
   suggested_hashtags: string[];
   local_market: string | null;
   brand_palette: { primary: string; secondary: string; accent: string; bg: string; text: string } | null;
   instagram_safe_palette: { bg: string; text: string; cta: string } | null;
   core_offer?: string | null;
   description?: string | null;
   services_list?: string[];
   suggested_cta?: string | null;
   keywords?: string[];
 }

export type AnalyzeSiteMetaSource = "home" | "fallback" | "og-only" | "ai-cache" | "base-cache";

export interface AnalyzeSiteMeta {
  source: AnalyzeSiteMetaSource;
  fetched_url: string;
  warnings: string[];
}

export interface AnalyzeSiteResponse {
  result: AnalyzeSiteResult;
  meta: AnalyzeSiteMeta;
  mode?: "base" | "ai" | "fallback";
  warning?: string;
  cached?: boolean;
}

// =================== Site Cache ===================

export function useSiteScanCache(domain: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["site-scan-cache", domain, user?.id],
    queryFn: async () => {
      if (!domain || !user) return null;
      const query = supabase
        .from("site_scan_cache")
        .select("*")
        .eq("domain", domain)
        .eq("user_id", user.id)
        .maybeSingle();
      
      return await handleSingleQuery<any>(query, {
        table: "site_scan_cache",
        operation: "select",
        filter: `domain=${domain}`,
        origin: "useSiteScanCache"
      }, { required: false });
    },
    enabled: !!domain && !!user,
  });
}

export function useSaveSiteScan() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ 
      domain, 
      scan_base, 
      scan_ai 
    }: { 
      domain: string; 
      scan_base?: AnalyzeSiteResult; 
      scan_ai?: AnalyzeSiteResult 
    }) => {
      if (!user) throw new Error("Não autenticado");
      
      const lookupQuery = supabase
        .from("site_scan_cache")
        .select("id, scan_base, scan_ai")
        .eq("domain", domain)
        .eq("user_id", user.id)
        .maybeSingle();
      
      const existing = await handleSingleQuery<any>(lookupQuery, {
        table: "site_scan_cache",
        operation: "select",
        filter: `domain=${domain}`,
        origin: "useSaveSiteScan:lookup"
      }, { required: false });

      const payload: any = {
        domain,
        user_id: user.id,
        last_scan_at: new Date().toISOString(),
      };

      if (scan_base) payload.scan_base = scan_base;
      if (scan_ai) payload.scan_ai = scan_ai;

      if (existing) {
        const updateQuery = supabase
          .from("site_scan_cache")
          .update(payload)
          .eq("id", (existing as any).id)
          .select()
          .maybeSingle();
        
        await handleSingleQuery(updateQuery, {
          table: "site_scan_cache",
          operation: "update",
          filter: `id=${(existing as any).id}`,
          origin: "useSaveSiteScan:update"
        });
      } else {
        const insertQuery = supabase
          .from("site_scan_cache")
          .insert(payload)
          .select()
          .maybeSingle();
        
        await handleSingleQuery(insertQuery, {
          table: "site_scan_cache",
          operation: "insert",
          origin: "useSaveSiteScan:insert"
        });
      }
    },
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: ["site-scan-cache", variables.domain] });
    },
  });
}

export function useAnalyzeSite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ url, force_refresh = false, skip_ai = false }: { url: string; force_refresh?: boolean; skip_ai?: boolean }): Promise<AnalyzeSiteResponse> => {
      const { data, error } = await supabase.functions.invoke("analyze-site", { 
        body: { url, force_refresh, skip_ai } 
      });
      if (error) throw error;
      const payload = data as { 
        ok?: boolean; 
        result?: AnalyzeSiteResult; 
        meta?: AnalyzeSiteMeta; 
        error?: string; 
        firewall?: boolean;
        mode?: "base" | "ai" | "fallback";
        warning?: string;
        cached?: boolean;
      };
      if (!payload.ok || !payload.result) {
        const err = new Error(payload.error ?? "Falha na análise");
        (err as Error & { firewall?: boolean }).firewall = payload.firewall ?? false;
        throw err;
      }
      return {
        result: payload.result,
        meta: payload.meta ?? { source: "home", fetched_url: url, warnings: [] },
        mode: payload.mode,
        warning: payload.warning,
        cached: payload.cached
      };
    },
    onSuccess: (_, variables) => {
      const domain = new URL(variables.url).hostname;
      qc.invalidateQueries({ queryKey: ["site-scan-cache", domain] });
    }
  });
}

// =================== Approval Queue ===================

export function usePendingApproval() {
  // Realtime invalidation now handled centrally by useGlobalRealtimeSync
  // (mounted at the /agenda layout). No need for a per-hook channel anymore.
  return useQuery({
    queryKey: ["pending-approval"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("*")
        .eq("pending_approval", true)
        .order("scheduled_at", { ascending: true });
      if (error) throw error;
      return data as Post[];
    },
  });
}

export function usePendingApprovalCount() {
  return useQuery({
    queryKey: ["pending-approval-count"],
    queryFn: async () => {
      const { count, error } = await supabase
        .from("instagram_posts")
        .select("id", { count: "exact", head: true })
        .eq("pending_approval", true);
      if (error) throw error;
      return count ?? 0;
    },
    refetchInterval: 15_000,
  });
}

export function useApprovePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const query = supabase
        .from("instagram_posts")
        .update({ pending_approval: false, status: "scheduled" })
        .eq("id", id)
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<Post>(query, {
        table: "instagram_posts",
        operation: "update",
        filter: `id=${id}`,
        origin: "useApprovePost"
      });

      return data as Post;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["pending-approval-count"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useBulkApprove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return 0;
      const { error } = await supabase
        .from("instagram_posts")
        .update({ pending_approval: false, status: "scheduled" })
        .in("id", ids);
      if (error) throw error;
      return ids.length;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["pending-approval-count"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useBulkReject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      if (ids.length === 0) return 0;
      const { error } = await supabase.from("instagram_posts").delete().in("id", ids);
      if (error) throw error;
      return ids.length;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["pending-approval-count"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export interface RegenerateResult {
  previous: { title: string | null; caption: string; hashtags: string[] };
  next: { title: string | null; caption: string; hashtags: string[]; content_category: ContentCategory };
  generation_mode?: "ai" | "local_fallback";
  warning?: string;
}

export type RegenerateHint =
  | "tone_shift"
  | "compress"
  | "category_change"
  | "full"
  | "vary"
  | "aggressive"
  | "pain"
  | "direct"
  | "seller"
  | "fear_curve";

/** Converte erros de invoke (402/429) em mensagens amigáveis. */
function mapAiInvokeError(error: unknown): Error {
  const errMsg = (error as { message?: string })?.message ?? String(error);
  const errData = (error as { context?: { error?: string } })?.context ?? {};
  const raw = `${errMsg} ${JSON.stringify(errData)}`;
  if (raw.includes("402") || /cr[eé]ditos?\s*esgotad/i.test(raw)) {
    return new Error("Créditos de IA esgotados. Adicione saldo em Configurações → Cloud & AI para continuar.");
  }
  if (raw.includes("429") || /RATE_LIMIT/i.test(raw)) {
    return new Error("Limite de uso da IA atingido. Aguarde alguns instantes e tente novamente.");
  }
  return error instanceof Error ? error : new Error(errMsg);
}

export function useRegeneratePost() {
  return useMutation({
    mutationFn: async ({ post_id, hint, new_category }: { post_id: string; hint: RegenerateHint; new_category?: ContentCategory }) => {
      const { data, error } = await supabase.functions.invoke("regenerate-post", {
        body: { post_id, hint, new_category },
      });
      if (error) throw mapAiInvokeError(error);
      const payload = data as { ok: boolean; previous: RegenerateResult["previous"]; next: RegenerateResult["next"]; generation_mode?: RegenerateResult["generation_mode"]; warning?: string; error?: string };
      if (!payload.ok) throw new Error(payload.error ?? "Falha");
      return { previous: payload.previous, next: payload.next, generation_mode: payload.generation_mode, warning: payload.warning };
    },
  });
}

/** Gera 3 títulos alternativos agressivos via regenerate-post com hint=headlines_only. */
export function useGenerateHeadlines() {
  return useMutation({
    mutationFn: async (post_id: string): Promise<string[]> => {
      const { data, error } = await supabase.functions.invoke("regenerate-post", {
        body: { post_id, hint: "headlines_only" },
      });
      if (error) throw mapAiInvokeError(error);
      const payload = data as { ok: boolean; headlines?: string[]; warning?: string; error?: string };
      if (!payload.ok) throw new Error(payload.error ?? "Falha");
      return payload.headlines ?? [];
    },
  });
}

/** Duplica um post como rascunho (acumula munição de marketing). */
export function useDuplicateAsDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { source: Post; overrides?: Partial<Pick<Post, "title" | "caption" | "hashtags">> }) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const { source, overrides } = input;
      const query = supabase
        .from("instagram_posts")
        .insert({
          user_id: auth.user.id,
          title: overrides?.title ?? source.title,
          caption: overrides?.caption ?? source.caption,
          hashtags: overrides?.hashtags ?? source.hashtags,
          media_url: source.media_url,
          media_type: source.media_type,
          post_type: source.post_type,
          content_category: source.content_category,
          status: "draft",
          pending_approval: false,
          scheduled_at: null,
          source: "manual",
          timezone: source.timezone,
        })
        .select("*")
        .maybeSingle();
      
      const data = await handleSingleQuery<Post>(query, {
        table: "instagram_posts",
        operation: "insert",
        origin: "useDuplicateAsDraft"
      });

      return data as Post;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts", "drafts"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

export function useApplyRegenerate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, previous, next }: { id: string; previous: RegenerateResult["previous"]; next: RegenerateResult["next"] }) => {
      const query = supabase
        .from("instagram_posts")
        .update({
          previous_caption: previous.caption,
          title: next.title,
          caption: next.caption,
          hashtags: next.hashtags,
          content_category: next.content_category,
        })
        .eq("id", id)
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<Post>(query, {
        table: "instagram_posts",
        operation: "update",
        filter: `id=${id}`,
        origin: "useApplyRegenerate"
      });

      return data as Post;
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["creative-drafts"] });
      // Se for um rascunho, o store de revisão humana pode precisar de um refresh
      // Mas geralmente o cache do TanStack Query é suficiente se os componentes usarem useQuery
    },
  });
}

// =================== Conflict detection (next week) ===================

export function useNextWeekConflicts() {
  return useQuery({
    queryKey: ["next-week-conflicts"],
    queryFn: async () => {
      const now = new Date();
      const day = now.getDay();
      const daysToMon = (8 - day) % 7 || 7;
      const monday = new Date(now);
      monday.setDate(now.getDate() + daysToMon);
      monday.setHours(0, 0, 0, 0);
      const sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      sunday.setHours(23, 59, 59, 999);
      const { data, error } = await supabase
        .from("instagram_posts")
        .select("id, scheduled_at, title, source")
        .gte("scheduled_at", monday.toISOString())
        .lte("scheduled_at", sunday.toISOString())
        .eq("source", "manual");
      if (error) throw error;
      return (data ?? []) as Array<{ id: string; scheduled_at: string | null; title: string | null; source: string }>;
    },
  });
}

// =================== AI Generation ===================

export interface GeneratePostAIResponse {
  ok: true;
  caption: string;
  hashtags: string[];
  open_loop: string;
  retention_hook: string;
  next_post_suggestion: string;
  avatar_script: string;
  screen_captions: string[];
  viral_score: number;
  dsv_compliance: { ok: boolean; warnings: string[] };
  image:
    | {
        ok: true;
        storage_path: string;
        mime: string;
        format: "1:1" | "9:16";
        cached?: boolean;
      }
    | { ok: false; error: string }
    | null;
}

export interface GeneratePostAIError {
  ok: false;
  error: string;
}

function sanitize(msg: string): string {
  return msg.replace(/[<>]/g, "").slice(0, 240);
}

export function safeParseAIResponse(
  data: unknown,
): GeneratePostAIResponse | GeneratePostAIError {
  if (typeof data !== "object" || data === null) {
    return { ok: false, error: "Resposta inválida do servidor" };
  }
  const d = data as Record<string, unknown>;
  if (d.ok === false) {
    return { ok: false, error: sanitize(String(d.error ?? "Erro desconhecido")) };
  }
  if (typeof d.caption !== "string" || !d.caption.trim()) {
    return { ok: false, error: "Formato de resposta inesperado" };
  }
  return d as unknown as GeneratePostAIResponse;
}

export async function generatePostAI(args: {
  topic: string;
  postType: PostType;
  only?: "image";
  skipImage?: boolean;
  skipCache?: boolean;
}): Promise<GeneratePostAIResponse | GeneratePostAIError> {
  try {
    const { data, error } = await supabase.functions.invoke(
      "generate-post-ai",
      { body: args },
    );
    if (error) {
      return { ok: false, error: sanitize(error.message ?? "Falha ao gerar") };
    }
    return safeParseAIResponse(data);
  } catch (e) {
    return { ok: false, error: sanitize((e as Error).message) };
  }
}

// =================== Webhook Credentials (persistente) ===================

export type WebhookSlot = "make_primary" | "make_backup";

export interface WebhookCredential {
  id: string;
  slot: WebhookSlot;
  url: string;
  is_valid: boolean;
  last_heartbeat_at: string | null;
  last_heartbeat_status: "ok" | "failed" | "pending" | null;
}

const STORAGE_KEY_LEGACY = "make_webhook_url";

export function useWebhookCredentials() {
  return useQuery({
    queryKey: ["webhook-credentials"],
    queryFn: async (): Promise<WebhookCredential[]> => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return [];
      const { data, error } = await supabase
        .from("user_credentials")
        .select("id, label, encrypted_secret, is_valid, last_heartbeat_at, last_heartbeat_status")
        .eq("user_id", auth.user.id)
        .eq("provider", "webhook")
        .in("label", ["make_primary", "make_backup"]);
      if (error) throw error;
      return (data ?? []).map((r) => ({
        id: r.id,
        slot: r.label as WebhookSlot,
        url: r.encrypted_secret,
        is_valid: r.is_valid,
        last_heartbeat_at: r.last_heartbeat_at,
        last_heartbeat_status: r.last_heartbeat_status as WebhookCredential["last_heartbeat_status"],
      }));
    },
    refetchInterval: 60_000,
  });
}

export function useUpsertWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ slot, url }: { slot: WebhookSlot; url: string }) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      if (!url.startsWith("https://")) throw new Error("URL precisa ser HTTPS");

      const lookupQuery = supabase
        .from("user_credentials")
        .select("id")
        .eq("user_id", auth.user.id)
        .eq("provider", "webhook")
        .eq("label", slot)
        .maybeSingle();

      const existing = await handleSingleQuery<any>(lookupQuery, {
        table: "user_credentials",
        operation: "select",
        filter: `user_id=${auth.user.id},label=${slot}`,
        origin: "useUpdateWebhookUrl"
      }, { required: false });

      if (existing) {
        const updateQuery = supabase
          .from("user_credentials")
          .update({
            encrypted_secret: url,
            is_valid: true,
            updated_at: new Date().toISOString(),
          })
          .eq("id", (existing as any).id)
          .select()
          .maybeSingle();
        
        await handleSingleQuery(updateQuery, {
          table: "user_credentials",
          operation: "update",
          filter: `id=${(existing as any).id}`,
          origin: "useUpdateWebhookUrl:update"
        });
      } else {
        const insertQuery = supabase
          .from("user_credentials")
          .insert({
            user_id: auth.user.id,
            provider: "webhook",
            label: slot,
            encrypted_secret: url,
            is_valid: true,
          })
          .select()
          .maybeSingle();
        
        await handleSingleQuery(insertQuery, {
          table: "user_credentials",
          operation: "insert",
          origin: "useUpdateWebhookUrl:insert"
        });
      }
      try {
        localStorage.removeItem(STORAGE_KEY_LEGACY);
      } catch {
        /* ignore */
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["webhook-credentials"] });
    },
  });
}

export function useDeleteWebhook() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (slot: WebhookSlot) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const { error } = await supabase
        .from("user_credentials")
        .delete()
        .eq("user_id", auth.user.id)
        .eq("provider", "webhook")
        .eq("label", slot);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["webhook-credentials"] });
    },
  });
}

// =================== Image Generation ===================

export function useGeneratePostImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ post_id, style_hint }: { post_id: string; style_hint?: string }) => {
      const { data, error } = await supabase.functions.invoke("generate-post-image", {
        body: { post_id, style_hint },
      });
      if (error) throw new Error(error.message);
      const payload = data as { ok: boolean; media_url?: string; preview_url?: string; error?: string };
      if (!payload.ok) throw new Error(payload.error ?? "Falha ao gerar imagem");
      return payload as { ok: true; media_url: string; preview_url: string | null; mime: string };
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["creative-drafts"] });
    },
  });
}

/**
 * Resolve um media_url do banco (que pode ser caminho de bucket "post-media/...")
 * para uma URL HTTPS exibível. Cacheia por id do post.
 */
export function useResolvedMediaUrl(post: Pick<Post, "id" | "media_url"> | null | undefined) {
  return useQuery({
    queryKey: ["resolved-media", post?.id, post?.media_url],
    enabled: Boolean(post?.media_url),
    queryFn: async () => {
      const ref = post!.media_url!;
      if (ref.startsWith("https://") || ref.startsWith("http://")) return ref;
      const slash = ref.indexOf("/");
      if (slash <= 0) return null;
      const bucket = ref.slice(0, slash);
      const path = ref.slice(slash + 1);
      const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60);
      if (error) return null;
      return data?.signedUrl ?? null;
    },
    staleTime: 30 * 60_000,
  });
}

// =================== Post Series ===================

export const SERIES_EMOJIS = ["🔥", "💎", "💰", "🚀", "⚡", "🎯", "🏆", "🌟", "💪", "🧠"] as const;

export function useSeries(opts: { activeOnly?: boolean } = {}) {
  return useQuery({
    queryKey: ["series", { activeOnly: opts.activeOnly ?? false }],
    queryFn: async () => {
      let q = supabase.from("post_series").select("*").order("created_at", { ascending: false });
      if (opts.activeOnly) q = q.in("status", ["active", "paused"]);
      const { data, error } = await q;
      if (error) throw error;
      return data as PostSeries[];
    },
  });
}

export function useSeriesById(id: string | null | undefined) {
  return useQuery({
    queryKey: ["series", "by-id", id],
    queryFn: async () => {
      if (!id) return null;
      const query = supabase
        .from("post_series")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      
      return await handleSingleQuery<PostSeries>(query, {
        table: "post_series",
        operation: "select",
        filter: `id=${id}`,
        origin: "useSeriesById"
      }, { required: false });
    },
    enabled: !!id,
  });
}

export function useCreateSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      name: string;
      description?: string;
      total_days: number;
      emoji?: string;
      color?: string;
    }) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const insert: PostSeriesInsert = {
        user_id: auth.user.id,
        name: input.name,
        description: input.description ?? "",
        total_days: input.total_days,
        emoji: input.emoji ?? "🔥",
        color: input.color ?? "#C9A227",
      };
      const query = supabase
        .from("post_series")
        .insert(insert)
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<PostSeries>(query, {
        table: "post_series",
        operation: "insert",
        origin: "useCreateSeries"
      });

      return data as PostSeries;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["series"] }),
  });
}

export function useUpdateSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: PostSeriesUpdate }) => {
      const query = supabase
        .from("post_series")
        .update(patch)
        .eq("id", id)
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<PostSeries>(query, {
        table: "post_series",
        operation: "update",
        filter: `id=${id}`,
        origin: "useUpdateSeries"
      });

      return data as PostSeries;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["series"] }),
  });
}

export function useDeleteSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("post_series").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["series"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
    },
  });
}

/**
 * Vincula (ou desvincula) um post a uma série, definindo o dia.
 * - Passar series_id=null limpa o vínculo.
 * - Se series_day for omitido ao vincular, usa current_day+1 da série.
 */
export function useAssignPostToSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      post_id,
      series_id,
      series_day,
    }: {
      post_id: string;
      series_id: string | null;
      series_day?: number | null;
    }) => {
      let day: number | null = series_day ?? null;
      if (series_id && day === null) {
        const lookupQuery = supabase
          .from("post_series")
          .select("current_day,total_days")
          .eq("id", series_id)
          .limit(1)
          .maybeSingle();

        const s = await handleSingleQuery<any>(lookupQuery, {
          table: "post_series",
          operation: "select",
          filter: `id=${series_id}`,
          origin: "useAssignPostToSeries"
        });

        const next = Math.min((s.current_day ?? 0) + 1, s.total_days ?? 30);
        day = next;
      }
      const patch = series_id
        ? { series_id, series_day: day }
        : { series_id: null, series_day: null };
      const query = supabase
        .from("instagram_posts")
        .update(patch)
        .eq("id", post_id)
        .select("*")
        .maybeSingle();

      const data = await handleSingleQuery<Post>(query, {
        table: "instagram_posts",
        operation: "update",
        filter: `id=${post_id}`,
        origin: "useAssignPostToSeries"
      });

      return data as Post;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
      qc.invalidateQueries({ queryKey: ["pending-approval"] });
      qc.invalidateQueries({ queryKey: ["series"] });
    },
  });
}

// =================== Trend Capture Engine ===================

  export function useTrendingTermSignals(options: { forceRefresh?: boolean } = {}) {
    const { data: profile } = useContentProfile();
    const qc = useQueryClient();
    const [localForceRefresh, setLocalForceRefresh] = useState(options.forceRefresh || false);
    
    const fingerprint = getProfileFingerprint(profile);
    const query = useQuery({
      queryKey: ["trend-capture-signals", profile?.user_id, fingerprint, localForceRefresh],
      queryFn: async () => {
        console.log("[QA-Trends] Fetching trends. Force:", localForceRefresh, "Fingerprint:", fingerprint);
        const { trendCaptureEngine } = await import("@/services/trends/TrendCaptureEngine");
        
        // We need to pass forceRefresh to the engine or manager
        // The engine calls ExternalHypeManager.fetchAll(profile, allSearchTerms)
        // Let's modify TrendCaptureEngine.getRankedTrends to accept forceRefresh
        const results = await (trendCaptureEngine as any).getRankedTrends(profile || undefined, undefined, undefined, localForceRefresh);
        
        if (localForceRefresh) {
          setLocalForceRefresh(false);
        }
        
        return results;
      },
      staleTime: localForceRefresh ? 0 : 10 * 60_000,
    });
  
    const refresh = useCallback(async (force = true) => {
      if (force) setLocalForceRefresh(true);
      await qc.invalidateQueries({ queryKey: ["trend-capture-signals", profile?.user_id] });
      await query.refetch();
    }, [qc, profile?.user_id, query]);
  
    return { ...query, refresh };
  }

// =================== Viral News Detector ===================

export interface ViralNewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  viralScore: number;
  viralLevel: "baixo" | "medio" | "alto" | "explosivo";
  reasons: string[];
  recommendedFormat: "reels" | "carrossel" | "story" | "post_estatico";
   urgency: "baixa" | "media" | "alta" | "imediata" | "instantanea";
   urgencyScore?: number;
   impactLevel?: "operacional" | "estrategico" | "financeiro" | "reputacional";
  contentAngle: string;
  hookSuggestions: string[];
  saturated: boolean;
  saturationReason?: string;
  problem?: string;
  solution?: string;
  impact?: string;
  reason?: string;
  action?: string;
  actionPath?: string;
  matchScore?: number;
  matchLevel?: "low" | "medium" | "high";
   isGeneric?: boolean;
   semanticCoverage?: {
     score: number;
     matchedThemes: string[];
     status: "strong" | "weak" | "missing";
     missingContext?: string;
   };
   relevance_score?: number;
   compatibility_score?: number;
   saturation_score?: number;
   dna_filter_status?: "approved" | "rejected" | "warning";
   matchedTerms?: string[];
   contextReliability?: "high" | "low";
 }

export function useLogSignalInteraction() {
  return useMutation({
     mutationFn: async (input: {
       signal_id: string;
       signal_type: 'trend' | 'news';
       match_score: number;
       match_level: 'low' | 'medium' | 'high';
       problem: string;
       impact: string;
       solution: string;
       action: string;
       action_path: string;
       clicked?: boolean;
       matched_terms?: string[];
       semantic_score?: number;
       context_reliability?: string;
     }) => {
       const { data: auth } = await supabase.auth.getUser();
       if (!auth.user) return;
 
       const { error } = await supabase.from('signal_diagnosis_logs').insert({
         user_id: auth.user.id,
         ...input,
         clicked_at: input.clicked ? new Date().toISOString() : null
       });
      if (error) console.error("Error logging signal interaction:", error);
    }
  });
}

 export function useViralNews(options: { forceRefresh?: boolean } = {}) {
   const { data: profile } = useContentProfile();
   const [localForceRefresh, setLocalForceRefresh] = useState(options.forceRefresh || false);
   const qc = useQueryClient();
   
   const fingerprint = getProfileFingerprint(profile);
   const query = useQuery({
     queryKey: ["viral-news", profile?.user_id, fingerprint, localForceRefresh],
     queryFn: async (): Promise<ViralNewsItem[]> => {
       console.log("[QA-News] Fetching viral news. Force:", localForceRefresh, "Fingerprint:", fingerprint);
       const { data: rawData, error: collectError } = await supabase.functions.invoke("collect-viral-news", {
         body: { forceRefresh: localForceRefresh }
       });
       if (collectError) throw collectError;
       
       const newsList = rawData as any[];
       if (!newsList || newsList.length === 0) return [];
 
       const { viralNewsDetector } = await import("@/services/news/ViralNewsDetector");
       const results = viralNewsDetector.rankViralNews(newsList, profile || undefined);
       
       if (localForceRefresh) setLocalForceRefresh(false);
       
       return results;
     },
     staleTime: localForceRefresh ? 0 : 10 * 60_000,
     refetchOnWindowFocus: false,
   });
 
   const refresh = useCallback(async (force = true) => {
     if (force) setLocalForceRefresh(true);
     await qc.invalidateQueries({ queryKey: ["viral-news", profile?.user_id] });
     await query.refetch();
   }, [qc, profile?.user_id, query]);
 
   return { ...query, refresh };
 }

