/**
 * Server functions do piloto automático Acelera IA.
 * Roda exclusivamente no servidor (SSR/Worker) com auth via supabase RLS.
 *
 * Funções:
 *  - createCreativeDraft : grava base reaproveitável (substitui sessionStorage)
 *  - getCreativeDraft    : busca draft por id (com posse e expiração validadas)
 *  - listRecommendedBases: lê view recommended_bases (ranking)
 *  - startCreativeJob    : cria job persistido + N items (transacional + idempotente)
 *  - cancelCreativeJob   : marca cancelled + aborta itens queued
 *  - retryCreativeJobItem: refaz UM item sem regerar lote
 *  - getJobWithItems     : hidrata painel ativo
 *  - logCreativeEvent    : registra evento de analytics
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import {
  PROMPT_VERSION,
  buildIdempotencyKey,
  sanitizeDraft,
  validateDraft,
  type LayoutSpec,
} from "@/lib/creative-prompt-builder";
import { handleSingleQuery } from "./supabase-utils";

// ====================================================================
// Schemas
// ====================================================================

const OriginScreenSchema = z.enum([
  "rascunho",
  "aprovacao",
  "tendencia",
  "manual",
  "autopilot",
]);

const LayoutSchema: z.ZodType<LayoutSpec> = z.object({
  logoPosition: z.enum(["top-left", "top-right", "top-center"]).optional(),
  presenterPosition: z.enum(["right", "left", "center"]).optional(),
  headlinePosition: z.enum(["center", "top", "bottom"]).optional(),
  ctaPosition: z.enum(["bottom-center", "bottom-right", "bottom-left"]).optional(),
  aspectRatio: z.enum(["1:1", "4:5", "9:16"]).optional(),
  brandColors: z.array(z.string()).max(8).optional(),
});

const CreateDraftSchema = z.object({
  sourcePostId: z.string().uuid().optional().nullable(),
  originScreen: OriginScreenSchema,
  productInfo: z.string().min(1).max(4000),
  basePrompt: z.string().max(4000).optional().default(""),
  referenceImageUrl: z.string().url().optional().nullable(),
  variations: z.array(z.string().max(200)).max(24).optional().default([]),
  count: z.number().int().min(1).max(48).optional().default(12),
});

const StartJobSchema = z.object({
  draftId: z.string().uuid(),
  referenceImageUrl: z.string().url(),
  basePrompt: z.string().min(10).max(4000),
  productInfo: z.string().min(20).max(4000),
  variations: z.array(z.string().max(200)).max(24),
  count: z.number().int().min(1).max(48),
  layoutSpec: LayoutSchema.optional(),
});

const LogEventSchema = z.object({
  event: z.string().min(1).max(80),
  jobId: z.string().uuid().optional().nullable(),
  draftId: z.string().uuid().optional().nullable(),
  payload: z.record(z.string(), z.unknown()).optional().default({}),
});

// ====================================================================
// createCreativeDraft
// ====================================================================

export const createCreativeDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CreateDraftSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const { data: row, error } = await supabase
      .from("creative_drafts")
      .insert({
        user_id: String(userId),
        source_post_id: data.sourcePostId ?? null,
        origin_screen: data.originScreen,
        product_info: data.productInfo,
        base_prompt: data.basePrompt ?? "",
        reference_image_url: data.referenceImageUrl ?? null,
        variations: data.variations ?? [],
        count: data.count ?? 12,
        status: "ready",
      })
      .select("id, created_at")
      .maybeSingle();

    if (error) {
      console.error("[createCreativeDraft] Erro ao inserir rascunho:", error);
      throw new Error(`Falha ao criar base: ${error.message}`);
    }

    if (!row) {
      console.error("[createCreativeDraft] Inserção retornou vazio.");
      throw new Error("Falha ao criar rascunho: nenhum registro retornado.");
    }

    // log de auditoria
    await supabase.from("creative_job_logs").insert({
      user_id: userId,
      draft_id: row.id,
      event: "draft_created",
      payload: {
        origin_screen: data.originScreen,
        source_post_id: data.sourcePostId ?? null,
        count: data.count ?? 12,
      },
    });

    return { draftId: row.id, createdAt: row.created_at };
  });

// ====================================================================
// getCreativeDraft
// ====================================================================

export const getCreativeDraft = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ draftId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const query = supabase
      .from("creative_drafts")
      .select("*")
      .eq("id", data.draftId)
      .maybeSingle();
    
    const row = await handleSingleQuery<any>(query, {
      table: "creative_drafts",
      operation: "select",
      filter: `id=${data.draftId}`,
      origin: "getCreativeDraft"
    }, { required: false });

    return { draft: row };
  });

// ====================================================================
// listRecommendedBases
// ====================================================================

export const listRecommendedBases = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ limit: z.number().int().min(1).max(50).optional().default(24) }).parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rows, error } = await supabase
      .from("recommended_bases" as never)
      .select(
        "id, title, caption, content_category, post_type, status, scheduled_at, posted_at, quality_score, recommendation_score, created_at",
      )
      .order("recommendation_score", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error(`Falha ao carregar bases recomendadas: ${error.message}`);
    return { bases: rows ?? [] };
  });

// ====================================================================
// startCreativeJob (transacional + idempotente)
// ====================================================================

export const startCreativeJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => StartJobSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // 1) sanitização + validação defensiva
    const draft = sanitizeDraft({
      productInfo: data.productInfo,
      basePrompt: data.basePrompt,
      variations: data.variations,
      count: data.count,
      layoutSpec: data.layoutSpec ?? {},
    });
    const validation = validateDraft({
      productInfo: draft.productInfo,
      basePrompt: draft.basePrompt,
      variations: draft.variations,
      count: draft.count,
    });
    if (!validation.ok) {
      throw new Error(validation.errors[0] || "Setup inválido");
    }

    // 2) idempotência
    const idempotencyKey = await buildIdempotencyKey({
      draftId: data.draftId,
      basePrompt: draft.basePrompt,
      productInfo: draft.productInfo,
      variations: draft.variations,
      count: draft.count,
    });

    // 3) tenta inserir job (unique constraint impede duplicação)
    type JobInsert = Database["public"]["Tables"]["creative_jobs"]["Insert"];
    const newJob: JobInsert = {
      user_id: String(userId),
      draft_id: data.draftId,
      idempotency_key: idempotencyKey,
      status: "queued",
      total: draft.count,
      prompt_version: PROMPT_VERSION,
      layout_spec: draft.layout as never,
    };
    let jobRow: any;
    let insertErr: any;

    try {
      const insertPromise = supabase
        .from("creative_jobs")
        .insert(newJob)
        .select("id, status, created_at")
        .maybeSingle();

      jobRow = await handleSingleQuery<any>(insertPromise, {
        table: "creative_jobs",
        operation: "insert",
        origin: "startCreativeJob"
      });
    } catch (err) {
      insertErr = err;
    }

    // 3a) colisão de idempotência → retorna o job existente
    if (insertErr) {
      const existingQuery = supabase
        .from("creative_jobs")
        .select("id, status, created_at")
        .eq("user_id", userId)
        .eq("idempotency_key", idempotencyKey)
        .limit(1)
        .maybeSingle();

      const existing = await handleSingleQuery<any>(existingQuery, {
        table: "creative_jobs",
        operation: "select",
        filter: `idempotency_key=${idempotencyKey}`,
        origin: "startCreativeJob:existing"
      }, { required: false });

      if (existing) {
        await supabase.from("creative_job_logs").insert({
          user_id: userId,
          job_id: existing.id,
          draft_id: data.draftId,
          event: "idempotency_key_collision",
          payload: { idempotency_key: idempotencyKey },
        });
        return {
          jobId: existing.id,
          status: existing.status,
          deduplicated: true,
          referenceImageUrl: data.referenceImageUrl,
        };
      }
      throw new Error(`Falha ao criar job: ${insertErr.message}`);
    }

    if (!jobRow) {
      console.error("[startCreativeJob] Inserção não retornou dados e não houve erro.");
      throw new Error("Falha ao criar job: inserção não retornou dados.");
    }

    // 4) cria N itens com prompt já materializado
    const { buildSlotPrompt } = await import("@/lib/creative-prompt-builder");
    type ItemInsert = Database["public"]["Tables"]["creative_job_items"]["Insert"];
    const items: ItemInsert[] = Array.from({ length: draft.count }).map((_, i) => {
      const variation = draft.variations.length
        ? draft.variations[i % draft.variations.length]
        : "";
      const prompt = buildSlotPrompt({
        basePrompt: draft.basePrompt,
        productInfo: draft.productInfo,
        variation,
        index: i,
        layout: draft.layout,
      });
      return {
        job_id: jobRow.id,
        user_id: String(userId),
        slot_index: i,
        variation: variation || null,
        prompt,
        status: "queued",
      };
    });
    const { error: itemsErr } = await supabase.from("creative_job_items").insert(items);
    if (itemsErr) {
      // rollback manual
      if (jobRow) {
        await supabase.from("creative_jobs").delete().eq("id", jobRow.id);
      }
      throw new Error(`Falha ao criar slots: ${itemsErr.message}`);
    }

    // 5) atualiza draft com a referência da imagem (se ainda não tiver)
    await supabase
      .from("creative_drafts")
      .update({ reference_image_url: data.referenceImageUrl })
      .eq("id", data.draftId)
      .is("reference_image_url", null);

    // 6) log de início
    await supabase.from("creative_job_logs").insert({
      user_id: userId,
      job_id: jobRow.id,
      draft_id: data.draftId,
      event: "batch_created",
      payload: { total: draft.count, prompt_version: PROMPT_VERSION },
    });
    return {
      jobId: jobRow.id,
      status: jobRow.status,
      deduplicated: false,
      referenceImageUrl: data.referenceImageUrl,
    };
  });

// ====================================================================
// getJobWithItems
// ====================================================================

export const getJobWithItems = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ json: string }> => {
    const { supabase } = context;
    const jobQuery = supabase
      .from("creative_jobs")
      .select("*")
      .eq("id", data.jobId)
      .maybeSingle();
    
    const job = await handleSingleQuery<any>(jobQuery, {
      table: "creative_jobs",
      operation: "select",
      filter: `id=${data.jobId}`,
      origin: "getJobWithItems"
    }, { required: false });

    if (!job) {
      return { json: JSON.stringify({ job: null, items: [], draft: null }) };
    }

    const { data: items, error: itemsErr } = await supabase
      .from("creative_job_items")
      .select("*")
      .eq("job_id", data.jobId)
      .order("slot_index", { ascending: true });
    if (itemsErr) throw new Error(itemsErr.message);

    let draft: unknown = null;
    if (job.draft_id) {
      const draftQuery = await supabase
        .from("creative_drafts")
        .select("*")
        .eq("id", job.draft_id)
        .maybeSingle();
      
      draft = await handleSingleQuery<any>(draftQuery, {
        table: "creative_drafts",
        operation: "select",
        filter: `id=${job.draft_id}`,
        origin: "getJobWithItems:draft"
      }, { required: false });
    }

    return { json: JSON.stringify({ job, items: items ?? [], draft }) };
  });

// ====================================================================
// listJobs (histórico)
// ====================================================================

export const listCreativeJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        limit: z.number().int().min(1).max(100).optional().default(30),
        status: z
          .enum(["queued", "processing", "partial_success", "completed", "failed", "cancelled"])
          .optional(),
      })
      .parse(input ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    // Histórico: payload enxuto (sem layout_spec/idempotency_key/prompt_version)
    let q = supabase
      .from("creative_jobs")
      .select(
        "id,status,total,done,failed,started_at,finished_at,created_at,updated_at,error_code,error_message,draft_id",
      )
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.status) q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    return { jobs: rows ?? [] };
  });

// ====================================================================
// cancelCreativeJob
// ====================================================================

export const cancelCreativeJob = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ jobId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("creative_jobs")
      .update({ status: "cancelled", finished_at: new Date().toISOString() })
      .eq("id", data.jobId)
      .in("status", ["queued", "processing"]);
    if (error) throw new Error(error.message);

    await supabase
      .from("creative_job_items")
      .update({ status: "skipped" })
      .eq("job_id", data.jobId)
      .eq("status", "queued");

    await supabase.from("creative_job_logs").insert({
      user_id: userId,
      job_id: data.jobId,
      event: "batch_cancelled",
      payload: {},
    });
    return { ok: true };
  });

// ====================================================================
// retryCreativeJobItem (reabre 1 slot, sem regerar lote)
// ====================================================================

export const retryCreativeJobItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ jobId: z.string().uuid(), slotIndex: z.number().int().min(0).max(48) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const admin = supabaseAdmin;

    // valida posse via RLS-safe check
    const { data: job, error: jobErr } = await admin
      .from("creative_jobs")
      .select("id, user_id, status")
      .eq("id", data.jobId)
      .limit(1)
      .maybeSingle();
    if (jobErr) throw new Error(jobErr.message);
    if (!job || job.user_id !== userId) throw new Error("Job não encontrado");

    const { error: updErr } = await admin
      .from("creative_job_items")
      .update({ status: "queued", error_code: null, error_message: null })
      .eq("job_id", data.jobId)
      .eq("slot_index", data.slotIndex);
    if (updErr) throw new Error(updErr.message);

    // se job estava finalizado, reabre como processing
    if (["completed", "partial_success", "failed"].includes(job.status)) {
      await admin
        .from("creative_jobs")
        .update({ status: "queued", finished_at: null, error_code: null, error_message: null })
        .eq("id", data.jobId);
    }

    await admin.from("creative_job_logs").insert({
      user_id: userId,
      job_id: data.jobId,
      event: "item_retry_requested",
      payload: { slot_index: data.slotIndex },
    });

    return { ok: true };
  });

// ====================================================================
// logCreativeEvent (analytics genérico do front)
// ====================================================================

export const logCreativeEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => LogEventSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await supabase.from("creative_job_logs").insert({
      user_id: String(userId),
      job_id: data.jobId ?? null,
      draft_id: data.draftId ?? null,
      event: data.event,
      payload: (data.payload ?? {}) as never,
    });
    return { ok: true };
  });
