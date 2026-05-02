/**
 * Hooks client-side do Acelera IA piloto automático.
 * - useCreativeDraft       : hidrata por id
 * - useRecommendedBases    : ranking de copy reutilizável
 * - useCreativeJob         : job + items (com realtime + invalidação)
 * - useStartCreativeJob    : cria job (tem deduplicação)
 * - useCancelCreativeJob   : aborta lote
 * - useRetryCreativeJobItem: reabre 1 slot
 * - useCreativeJobsHistory : tabela de histórico
 * - useCreativeAnalytics   : dispara eventos de auditoria
 */

import { useEffect, useMemo } from "react";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { handleSingleQuery } from "./supabase-utils";
import {
  cancelCreativeJob,
  createCreativeDraft,
  getCreativeDraft,
  getJobWithItems,
  listCreativeJobs,
  listRecommendedBases,
  logCreativeEvent,
  retryCreativeJobItem,
  startCreativeJob,
} from "@/lib/creative-jobs.functions";
import type { Database } from "@/integrations/supabase/types";

// ====== Tipos públicos =================================================

export type CreativeJobRow = Database["public"]["Tables"]["creative_jobs"]["Row"];
export type CreativeJobItemRow = Database["public"]["Tables"]["creative_job_items"]["Row"];
export type CreativeDraftRow = Database["public"]["Tables"]["creative_drafts"]["Row"];

export interface RecommendedBase {
  id: string;
  title: string | null;
  caption: string;
  content_category: string | null;
  post_type: string | null;
  status: string;
  scheduled_at: string | null;
  posted_at: string | null;
  quality_score: number | null;
  recommendation_score: number;
  created_at: string;
}

// ====== Draft ===========================================================

export function useCreativeDraft(draftId: string | null | undefined) {
  return useQuery({
    queryKey: ["creative-draft", draftId],
    enabled: !!draftId,
    staleTime: 60_000,
    queryFn: async () => {
      const query = supabase
        .from("creative_drafts")
        .select("*")
        .eq("id", draftId!)
        .maybeSingle();
      
      return await handleSingleQuery<CreativeDraftRow>(query, {
        table: "creative_drafts",
        operation: "select",
        filter: `id=${draftId}`,
        origin: "useCreativeDraft"
      });
    },
  });
}

export type CreateCreativeDraftInput = {
  sourcePostId?: string | null;
  originScreen: "rascunho" | "aprovacao" | "tendencia" | "manual" | "autopilot";
  productInfo: string;
  basePrompt?: string;
  referenceImageUrl?: string | null;
  variations?: string[];
  count?: number;
};

export function useCreateCreativeDraft() {
  return useMutation({
    mutationFn: async (input: CreateCreativeDraftInput) => {
      const { data: auth } = await supabase.auth.getUser();
      
      const query = supabase
        .from("creative_drafts")
        .insert({
          user_id: auth.user?.id as any,
          source_post_id: input.sourcePostId ?? null,
          origin_screen: input.originScreen,
          product_info: input.productInfo,
          base_prompt: input.basePrompt ?? "",
          reference_image_url: input.referenceImageUrl ?? null,
          variations: input.variations ?? [],
          count: input.count ?? 12,
          status: "ready",
        } as any)
        .select("id, created_at")
        .maybeSingle();

      const row = await handleSingleQuery<any>(query, {
        table: "creative_drafts",
        operation: "insert",
        origin: "useCreateCreativeDraft"
      });

      return { draftId: row.id, createdAt: row.created_at };
    },
  });
}

// ====== Recommended bases ==============================================

export function useRecommendedBases(limit = 24) {
  return useQuery({
    queryKey: ["recommended-bases", limit],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { bases } = await listRecommendedBases({ data: { limit } });
      return bases as unknown as RecommendedBase[];
    },
  });
}

// ====== Job + items + realtime =========================================

export interface JobBundle {
  job: CreativeJobRow | null;
  items: CreativeJobItemRow[];
  draft: CreativeDraftRow | null;
}

export function useCreativeJob(jobId: string | null | undefined) {
  const qc = useQueryClient();

  const query = useQuery<JobBundle>({
    queryKey: ["creative-job", jobId],
    enabled: !!jobId,
    refetchInterval: (q) => {
      const data = q.state.data as JobBundle | undefined;
      if (!data?.job) return false;
      // só faz polling longo enquanto rodando — realtime cobre o resto
      return ["queued", "processing"].includes(data.job.status) ? 8_000 : false;
    },
    queryFn: async () => {
      const jobPromise = supabase.from('creative_jobs').select('*').eq('id', jobId!).maybeSingle();
      const data = await handleSingleQuery<any>(jobPromise, {
        table: 'creative_jobs',
        operation: 'select',
        filter: `id=${jobId}`,
        origin: 'useCreativeJob'
      }, { required: false });

      if (!data) return { job: null, items: [], draft: null };

      const { data: items } = await supabase.from('creative_job_items').select('*').eq('job_id', jobId!).order('slot_index', { ascending: true });
      
      let draft = null;
      if (data.draft_id) {
        const draftPromise = supabase.from('creative_drafts').select('*').eq('id', data.draft_id).maybeSingle();
        draft = await handleSingleQuery<any>(draftPromise, {
          table: 'creative_drafts',
          operation: 'select',
          filter: `id=${data.draft_id}`,
          origin: 'useCreativeJob:draft'
        }, { required: false });
      }

      return { job: data as any, items: (items || []) as any, draft: (draft || null) as any };
    },
  });

  useEffect(() => {
    if (!jobId) return;
    const channel = supabase
      .channel(`creative-job:${jobId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "creative_job_items",
          filter: `job_id=eq.${jobId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const old = payload.old as Partial<CreativeJobItemRow> | null;
            if (old?.id) removeItem(qc, jobId, old.id);
            return;
          }
          const row = payload.new as CreativeJobItemRow | null;
          if (row && typeof row.slot_index === "number") {
            patchItem(qc, jobId, row);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "creative_jobs",
          filter: `id=eq.${jobId}`,
        },
        (payload) => {
          const row = payload.new as CreativeJobRow | null;
          if (row?.id) patchJob(qc, jobId, row);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [jobId, qc]);

  return query;
}

function patchItem(qc: QueryClient, jobId: string, row: CreativeJobItemRow) {
  qc.setQueryData<JobBundle>(["creative-job", jobId], (prev) => {
    if (!prev) return prev;
    const items = [...prev.items];
    const idx = items.findIndex((it) => it.slot_index === row.slot_index);
    if (idx >= 0) items[idx] = { ...items[idx], ...row };
    else items.push(row);
    items.sort((a, b) => a.slot_index - b.slot_index);
    return { ...prev, items };
  });
}

function removeItem(qc: QueryClient, jobId: string, itemId: string) {
  qc.setQueryData<JobBundle>(["creative-job", jobId], (prev) => {
    if (!prev) return prev;
    return { ...prev, items: prev.items.filter((it) => it.id !== itemId) };
  });
}

function patchJob(qc: QueryClient, jobId: string, row: CreativeJobRow) {
  qc.setQueryData<JobBundle>(["creative-job", jobId], (prev) => {
    if (!prev) return prev;
    return { ...prev, job: { ...prev.job, ...row } as CreativeJobRow };
  });
}

// ====== Start / Cancel / Retry ========================================

export type StartCreativeJobInput = {
  draftId: string;
  referenceImageUrl: string;
  basePrompt: string;
  productInfo: string;
  variations: string[];
  count: number;
  layoutSpec?: {
    logoPosition?: "top-left" | "top-right" | "top-center";
    presenterPosition?: "right" | "left" | "center";
    headlinePosition?: "center" | "top" | "bottom";
    ctaPosition?: "bottom-center" | "bottom-right" | "bottom-left";
    aspectRatio?: "1:1" | "4:5" | "9:16";
    brandColors?: string[];
  };
};

export function useStartCreativeJob() {
  return useMutation({
    mutationFn: async (input: StartCreativeJobInput) => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;

      // 1) tenta inserir job
      const query = supabase
        .from("creative_jobs")
        .insert({
          user_id: userId as any,
          draft_id: input.draftId,
          status: "queued",
          total: input.count,
          layout_spec: input.layoutSpec as any,
        } as any)
        .select("id, status, created_at")
        .maybeSingle();

      const jobRow = await handleSingleQuery<any>(query, {
        table: "creative_jobs",
        operation: "insert",
        origin: "useStartCreativeJob"
      });

      // 2) cria N itens
      const items = Array.from({ length: input.count }).map((_, i) => ({
        job_id: jobRow.id,
        user_id: userId as any,
        slot_index: i,
        variation: input.variations[i % input.variations.length] || null,
        status: "queued",
      }));
      const { error: itemsErr } = await supabase.from("creative_job_items").insert(items as any);
      if (itemsErr) throw itemsErr;

      // 3) atualiza draft
      await supabase
        .from("creative_drafts")
        .update({ reference_image_url: input.referenceImageUrl })
        .eq("id", input.draftId);

      return { jobId: jobRow.id, status: jobRow.status };
    },
  });
}

export function useCancelCreativeJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (jobId: string) => {
      const { error } = await supabase
        .from("creative_jobs")
        .update({ status: "cancelled", finished_at: new Date().toISOString() })
        .eq("id", jobId)
        .in("status", ["queued", "processing"]);
      if (error) throw error;

      await supabase
        .from("creative_job_items")
        .update({ status: "skipped" })
        .eq("job_id", jobId)
        .eq("status", "queued");

      const { data: auth } = await supabase.auth.getUser();
      await supabase.from("creative_job_logs").insert({
        user_id: auth.user?.id as any,
        job_id: jobId,
        event: "batch_cancelled",
        payload: {},
      } as any);

      return { ok: true };
    },
    onSuccess: (_d, jobId) => {
      void qc.invalidateQueries({ queryKey: ["creative-job", jobId] });
      void qc.invalidateQueries({ queryKey: ["creative-jobs-history"] });
    },
  });
}

export function useRetryCreativeJobItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: { jobId: string; slotIndex: number }) => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;

      const query = supabase
        .from("creative_jobs")
        .select("id, user_id, status")
        .eq("id", args.jobId)
        .maybeSingle();
      
      const job = await handleSingleQuery<any>(query, {
        table: "creative_jobs",
        operation: "select",
        filter: `id=${args.jobId}`,
        origin: "useRetryCreativeJobItem"
      });

      if (job.user_id !== userId) throw new Error("Job não encontrado");

      const { error: updErr } = await supabase
        .from("creative_job_items")
        .update({ status: "queued", error_code: null, error_message: null })
        .eq("job_id", args.jobId)
        .eq("slot_index", args.slotIndex);
      if (updErr) throw updErr;

      if (["completed", "partial_success", "failed"].includes(job.status)) {
        await supabase
          .from("creative_jobs")
          .update({ status: "queued", finished_at: null, error_code: null, error_message: null })
          .eq("id", args.jobId);
      }

      await supabase.from("creative_job_logs").insert({
        user_id: userId as any,
        job_id: args.jobId,
        event: "item_retry_requested",
        payload: { slot_index: args.slotIndex },
      } as any);

      return { ok: true };
    },
    onSuccess: (_d, args) => {
      void qc.invalidateQueries({ queryKey: ["creative-job", args.jobId] });
      // O backend re-enfileira o item; o watchdog (resume-stuck-jobs) ou o
      // próximo tick do cron processa. Realtime + polling cobrem a UI.
    },
  });
}

// ====== Histórico =====================================================

export function useCreativeJobsHistory(opts?: { limit?: number; status?: CreativeJobRow["status"] }) {
  return useQuery({
    queryKey: ["creative-jobs-history", opts?.limit ?? 30, opts?.status ?? "all"],
    // Lista de histórico muda raramente; cache 60s + GC 10min reduz round-trips.
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      let q = supabase
        .from("creative_jobs")
        .select(
          "id,status,total,done,failed,started_at,finished_at,created_at,updated_at,error_code,error_message,draft_id",
        )
        .order("created_at", { ascending: false })
        .limit(opts?.limit ?? 30);
      if (opts?.status && opts.status !== "all") q = q.eq("status", opts.status);
      const { data, error } = await q;
      if (error) throw error;
      return data as CreativeJobRow[];
    },
  });
}

// ====== Logs estruturados de um job ===================================

export type CreativeJobLogRow =
  Database["public"]["Tables"]["creative_job_logs"]["Row"];

/**
 * Carrega o stream de logs estruturados de um job.
 * - Polling de 5s apenas se o job está ativo (queued/processing).
 * - Job finalizado = staleTime Infinity (logs imutáveis), sem refetch.
 * - select() específico, sem coluna user_id (não usada no viewer).
 */
export function useCreativeJobLogs(
  jobId: string | null | undefined,
  opts?: { isActive?: boolean },
) {
  const isActive = opts?.isActive ?? true;
  return useQuery({
    queryKey: ["creative-job-logs", jobId],
    enabled: !!jobId,
    staleTime: isActive ? 5_000 : Infinity,
    gcTime: 10 * 60_000,
    refetchInterval: isActive ? 5_000 : false,
    refetchOnWindowFocus: isActive,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("creative_job_logs")
        .select("id,job_id,event,payload,created_at")
        .eq("job_id", jobId!)
        .order("created_at", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as CreativeJobLogRow[];
    },
  });
}

// ====== Analytics =====================================================

export function useCreativeAnalytics() {
  return useMemo(
    () => ({
      track: (event: string, payload?: Record<string, unknown>, ids?: { jobId?: string; draftId?: string }) => {
        void (async () => {
          const { data: auth } = await supabase.auth.getUser();
          await supabase.from("creative_job_logs").insert({
            user_id: auth.user?.id as any,
            job_id: ids?.jobId ?? null,
            draft_id: ids?.draftId ?? null,
            event: event as any,
            payload: (payload ?? {}) as any,
          } as any);
        })();
      },
    }),
    [],
  );
}

// ====== Helper: contadores derivados ==================================

export interface JobCounts {
  total: number;
  done: number;
  failed: number;
  processing: number;
  queued: number;
}

export function deriveJobCounts(items: CreativeJobItemRow[]): JobCounts {
  let done = 0,
    failed = 0,
    processing = 0,
    queued = 0;
  for (const it of items) {
    if (it.status === "done") done++;
    else if (it.status === "error") failed++;
    else if (it.status === "processing") processing++;
    else if (it.status === "queued" || it.status === "skipped") queued++;
  }
  return { total: items.length, done, failed, processing, queued };
}
