import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Post = Database["public"]["Tables"]["instagram_posts"]["Row"];
export type PostInsert = Database["public"]["Tables"]["instagram_posts"]["Insert"];
export type PostUpdate = Database["public"]["Tables"]["instagram_posts"]["Update"];
export type PostStatus = Database["public"]["Enums"]["post_status"];
export type PostType = Database["public"]["Enums"]["post_type"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type ContentProfile = Database["public"]["Tables"]["user_content_profile"]["Row"];
export type Template = Database["public"]["Tables"]["post_templates"]["Row"];
export type PostEvent = Database["public"]["Tables"]["post_events"]["Row"];
export type HashtagPerf = Database["public"]["Tables"]["hashtag_performance"]["Row"];
export type AutoPilotConfig = Database["public"]["Tables"]["auto_pilot_config"]["Row"];
export type AutoPilotConfigInsert = Database["public"]["Tables"]["auto_pilot_config"]["Insert"];
export type AutoPilotConfigUpdate = Database["public"]["Tables"]["auto_pilot_config"]["Update"];
export type AutopilotRun = Database["public"]["Tables"]["autopilot_runs"]["Row"];
export type ContentCategory = "educational" | "engagement" | "inspirational" | "sales";

export const CATEGORY_META: Record<ContentCategory, { label: string; color: string; emoji: string }> = {
  educational: { label: "Educativo", color: "#3B82F6", emoji: "📘" },
  engagement: { label: "Engajamento", color: "#10B981", emoji: "💚" },
  inspirational: { label: "Inspiracional", color: "#8B5CF6", emoji: "💜" },
  sales: { label: "Venda", color: "#EF4444", emoji: "❤️" },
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
      const { data, error } = await supabase
        .from("instagram_posts")
        .insert({ ...input, user_id: auth.user.id })
        .select("*")
        .single();
      if (error) throw error;

      await supabase.from("post_events").insert({
        post_id: data.id,
        user_id: auth.user.id,
        event_type: "created",
        payload: { source: "ui" },
      });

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
      const { data, error } = await supabase
        .from("instagram_posts")
        .update(patch)
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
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
      const { data, error } = await supabase
        .from("instagram_posts")
        .insert(insert)
        .select("*")
        .single();
      if (error) throw error;

      await supabase.from("post_events").insert({
        post_id: data.id,
        user_id: auth.user.id,
        event_type: "duplicated",
        payload: { from_post_id: source.id },
      });

      return data as Post;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
  });
}

// =================== Profile ===================

export function useProfile() {
  return useQuery({
    queryKey: ["profile"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", auth.user.id)
        .maybeSingle();
      if (error) throw error;
      return data as Profile | null;
    },
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Profile>) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const { data, error } = await supabase
        .from("profiles")
        .update(patch)
        .eq("user_id", auth.user.id)
        .select("*")
        .single();
      if (error) throw error;
      return data as Profile;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

export function useContentProfile() {
  return useQuery({
    queryKey: ["content-profile"],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const { data, error } = await supabase
        .from("user_content_profile")
        .select("*")
        .eq("user_id", auth.user.id)
        .maybeSingle();
      if (error) throw error;
      return data as ContentProfile | null;
    },
  });
}

export function useUpdateContentProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<ContentProfile>) => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error("Não autenticado");
      const { data, error } = await supabase
        .from("user_content_profile")
        .update(patch)
        .eq("user_id", auth.user.id)
        .select("*")
        .single();
      if (error) throw error;
      return data as ContentProfile;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["content-profile"] });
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
      const { data, error } = await supabase
        .from("post_templates")
        .insert({ ...input, user_id: auth.user.id })
        .select("*")
        .single();
      if (error) throw error;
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
  const payload = ct.includes("application/json") ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = typeof payload === "string" ? payload : (payload as { error?: string }).error ?? "Erro";
    throw new Error(msg);
  }
  return payload as T;
}
