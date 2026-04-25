// Acelera IA — API client (frontend).
// - upload de imagem de referência para storage
// - chamada ao endpoint server-side com SSE
// - fallback realtime via supabase.channel
// - hooks de query para histórico

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Creative = Database["public"]["Tables"]["acelera_creatives"]["Row"];
export type CreativeStatus = "queued" | "processing" | "done" | "error";

export interface LayoutSpec {
  logoPosition?: "top-left" | "top-right" | "top-center";
  presenterPosition?: "right" | "left" | "center";
  headlinePosition?: "center" | "top" | "bottom";
  ctaPosition?: "bottom-center" | "bottom-right" | "bottom-left";
  aspectRatio?: "1:1" | "4:5" | "9:16";
  brandColors?: string[];
}

export interface BatchRequest {
  referenceImageUrl: string;
  basePrompt: string;
  productInfo: string;
  variations: string[];
  count: number;
  layoutSpec?: LayoutSpec;
}

export interface BatchSlotEvent {
  index: number;
  status: CreativeStatus;
  imageUrl?: string;
  variation?: string;
  error?: string;
}

export interface BatchEvents {
  onStart?: (info: { total: number; batchId: string }) => void;
  onSlot?: (e: BatchSlotEvent) => void;
  onComplete?: (info: { success: number; failed: number; total: number; batchId: string }) => void;
  onError?: (info: { code?: string; message: string }) => void;
}

const ENDPOINT = "/api/acelera/generate-batch"; // Este será atualizado para o novo fluxo assíncrono
const CREATE_BATCH_ENDPOINT = "create-creative-batch";
const PROCESS_JOBS_ENDPOINT = "process-creative-jobs";

// ============== Upload da imagem de referência =====================

export async function uploadReferenceImage(file: File): Promise<string> {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData?.user) throw new Error("Sessão inválida. Faça login novamente.");
  const userId = userData.user.id;

  if (!file.type.startsWith("image/")) throw new Error("Arquivo não é uma imagem.");
  if (file.size > 8 * 1024 * 1024) throw new Error("Imagem maior que 8MB.");

  const ext = file.name.split(".").pop()?.toLowerCase().slice(0, 5) || "png";
  const safeExt = /^[a-z0-9]+$/.test(ext) ? ext : "png";
  const path = `${userId}/refs/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${safeExt}`;

  const { error: upErr } = await supabase.storage
    .from("acelera-creatives")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (upErr) throw new Error(`Upload falhou: ${upErr.message}`);

  const { data: pub } = supabase.storage.from("acelera-creatives").getPublicUrl(path);
  if (!pub?.publicUrl) throw new Error("Não foi possível obter URL pública.");
  return pub.publicUrl;
}

// ============== Streaming SSE da geração em lote ===================

export interface BatchHandle {
  abort: () => void;
}

export async function startBatchSSE(
  payload: BatchRequest,
  events: BatchEvents,
  signal?: AbortSignal,
): Promise<BatchHandle> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) {
    events.onError?.({ code: "NO_SESSION", message: "Sessão expirada — faça login novamente." });
    return { abort: () => {} };
  }

  const ctrl = new AbortController();
  if (signal) signal.addEventListener("abort", () => ctrl.abort(), { once: true });

  let resp: Response;
  try {
    resp = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
  } catch (e) {
    events.onError?.({ code: "NETWORK", message: e instanceof Error ? e.message : "Falha de rede" });
    return { abort: () => ctrl.abort() };
  }

  if (!resp.ok || !resp.body) {
    let msg = `Erro ${resp.status}`;
    let code: string | undefined;
    try {
      const j = (await resp.json()) as { error?: string; code?: string };
      msg = j.error || msg;
      code = j.code;
    } catch {
      /* ignore */
    }
    if (resp.status === 429) code = code || "RATE_LIMIT";
    if (resp.status === 402) code = code || "PAYMENT_REQUIRED";
    events.onError?.({ code, message: msg });
    return { abort: () => ctrl.abort() };
  }

  // Processa SSE em background — não bloqueia o caller.
  void (async () => {
    const reader = resp.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let done = false;
    while (!done) {
      const { done: streamDone, value } = await reader.read().catch(() => ({ done: true, value: undefined as Uint8Array | undefined }));
      if (streamDone) break;
      if (!value) continue;
      buffer += decoder.decode(value, { stream: true });

      let idx: number;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        let line = buffer.slice(0, idx);
        buffer = buffer.slice(idx + 1);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (!line || line.startsWith(":")) continue;
        if (!line.startsWith("data: ")) continue;
        const json = line.slice(6).trim();
        if (json === "[DONE]") {
          done = true;
          break;
        }
        try {
          const evt = JSON.parse(json) as Record<string, unknown>;
          dispatchEvent(evt, events);
        } catch {
          // JSON parcial — recoloca no buffer
          buffer = line + "\n" + buffer;
          break;
        }
      }
    }
    // flush
    if (buffer.trim()) {
      for (const raw of buffer.split("\n")) {
        if (!raw || raw.startsWith(":") || !raw.startsWith("data: ")) continue;
        const json = raw.slice(6).trim();
        if (!json || json === "[DONE]") continue;
        try {
          dispatchEvent(JSON.parse(json), events);
        } catch {
          /* ignore */
        }
      }
    }
  })();

  return { abort: () => ctrl.abort() };
}

function dispatchEvent(evt: Record<string, unknown>, events: BatchEvents) {
  const type = evt.event as string | undefined;
  if (type === "start") {
    events.onStart?.({ total: Number(evt.total) || 0, batchId: String(evt.batchId || "") });
  } else if (type === "slot") {
    events.onSlot?.({
      index: Number(evt.index) || 0,
      status: (evt.status as CreativeStatus) || "queued",
      imageUrl: evt.imageUrl as string | undefined,
      variation: evt.variation as string | undefined,
      error: evt.error as string | undefined,
    });
  } else if (type === "complete") {
    events.onComplete?.({
      success: Number(evt.success) || 0,
      failed: Number(evt.failed) || 0,
      total: Number(evt.total) || 0,
      batchId: String(evt.batchId || ""),
    });
  } else if (type === "error") {
    events.onError?.({ code: evt.code as string | undefined, message: String(evt.message || "Erro") });
  }
}

// ============== Realtime fallback ==================================
//
// IMPORTANTE: a subscription deve depender APENAS do batchId.
// Se incluirmos `onChange` na deps do useEffect, qualquer re-render
// do consumer (que recria a callback) destrói + recria o canal,
// matando o realtime continuamente. Solução: ref estável p/ callback.

export function useBatchRealtime(batchId: string | null, onChange: (row: Creative) => void) {
  const cbRef = useRef(onChange);
  useEffect(() => {
    cbRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!batchId) return;
    const channel = supabase
      .channel(`acelera:${batchId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "acelera_creatives", filter: `batch_id=eq.${batchId}` },
        (payload) => {
          const row = (payload.new ?? payload.old) as Creative | undefined;
          if (row) cbRef.current(row);
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [batchId]);
}

// ============== Histórico ==========================================

export function useBatchCreatives(batchId: string | null) {
  return useQuery({
    queryKey: ["acelera", "batch", batchId],
    enabled: !!batchId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("acelera_creatives")
        .select("*")
        .eq("batch_id", batchId!)
        .order("slot_index", { ascending: true });
      if (error) throw error;
      return (data || []) as Creative[];
    },
  });
}

export function useRecentCreatives(limit = 24) {
  return useQuery({
    queryKey: ["acelera", "recent", limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("acelera_creatives")
        .select("*")
        .eq("status", "done")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data || []) as Creative[];
    },
  });
}

// ============== Hook de orquestração do lote ======================

export type BatchLogLevel = "info" | "success" | "warn" | "error";
export interface BatchLogEntry {
  ts: number;
  level: BatchLogLevel;
  message: string;
  meta?: Record<string, unknown>;
}

export interface BatchState {
  batchId: string | null;
  total: number;
  slots: Map<number, BatchSlotEvent>;
  done: number;
  failed: number;
  processing: number;
  queued: number;
  isRunning: boolean;
  errorMessage: string | null;
  errorCode: string | null;
  startedAt: number | null;
  finishedAt: number | null;
  logs: BatchLogEntry[];
}

const MAX_LOGS = 200;

async function regenerateSlotApi(args: {
  batchId: string;
  slotIndex: number;
}): Promise<{ imageUrl: string; variation?: string | null }> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token;
  if (!token) throw new Error("Sessão expirada — faça login novamente.");

  const res = await fetch("/api/acelera/regenerate-slot", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ batchId: args.batchId, slotIndex: args.slotIndex }),
  });
  const json = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    imageUrl?: string;
    variation?: string | null;
    error?: string;
    code?: string;
  };
  if (!res.ok || !json.ok) {
    const message = json.error || `Erro ${res.status}`;
    const error = new Error(message) as Error & { code?: string };
    error.code = json.code;
    throw error;
  }
  return { imageUrl: String(json.imageUrl), variation: json.variation ?? null };
}

export function useAceleraBatch() {
  const [state, setState] = useState<BatchState>(() => emptyState());
  const handleRef = useRef<BatchHandle | null>(null);
  const qc = useQueryClient();

  const pushLog = useCallback((entry: Omit<BatchLogEntry, "ts">) => {
    setState((s) => {
      const logs = [...s.logs, { ...entry, ts: Date.now() }].slice(-MAX_LOGS);
      return { ...s, logs };
    });
  }, []);

  const start = useCallback(
    async (payload: BatchRequest) => {
      setState({ ...emptyState(), isRunning: true, total: payload.count, startedAt: Date.now() });
      pushLog({ level: "info", message: `Iniciando lote de ${payload.count} criativos` });

      try {
        // 1. Chamar Edge Function para criar o lote
        const { data: batchData, error: batchError } = await supabase.functions.invoke(CREATE_BATCH_ENDPOINT, {
          body: {
            prompt: payload.basePrompt,
            referenceImageUrl: payload.referenceImageUrl,
            count: payload.count,
            variations: payload.variations
          }
        });

        if (batchError) throw batchError;

        const batchId = batchData.batchId;
        setState(s => ({ ...s, batchId, total: payload.count, queued: payload.count }));
        pushLog({ level: "info", message: `Lote criado: ${batchId}` });

        // 2. Chamar Edge Function para processar (sem aguardar retorno longo)
        void supabase.functions.invoke(PROCESS_JOBS_ENDPOINT);
        pushLog({ level: "info", message: "Processamento iniciado em segundo plano." });

      } catch (err) {
        const message = err instanceof Error ? err.message : "Erro ao criar lote";
        setState(s => ({ ...s, isRunning: false, errorMessage: message, errorCode: "CREATE_ERROR" }));
        pushLog({ level: "error", message: `Erro: ${message}` });
      }
    },
    [pushLog]
  );

  // Polling para atualizar o status
  useEffect(() => {
    if (!state.batchId || !state.isRunning) return;

    const interval = setInterval(async () => {
      const { data: batch, error: batchErr } = await supabase
        .from('creative_batches')
        .select('*')
        .eq('id', state.batchId)
        .single();
      
      if (batchErr) return;

      const { data: jobs, error: jobsErr } = await supabase
        .from('creative_jobs')
        .select('*')
        .eq('batch_id', state.batchId);
      
      if (jobsErr) return;

      setState(s => {
        const slots = new Map(s.slots);
        jobs.forEach(job => {
          // Precisamos mapear o job para o formato esperado pelo grid
          // Como jobs na nova tabela não tem 'slot_index' sequencial explícito no insert da function,
          // vamos usar o index do loop por enquanto se não houver slot_index.
          // ADVERTÊNCIA: A tabela creative_jobs criada não tinha slot_index.
        });
        
        const counts = {
          done: batch.completed_jobs,
          failed: batch.failed_jobs,
          processing: jobs.filter(j => j.status === 'processing').length,
          queued: jobs.filter(j => j.status === 'pending').length
        };

        const isFinished = counts.done + counts.failed === s.total;

        return {
          ...s,
          ...counts,
          isRunning: !isFinished,
          finishedAt: isFinished ? (s.finishedAt || Date.now()) : null
        };
      });

      if (batch.status === 'completed' || batch.status === 'failed') {
        clearInterval(interval);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [state.batchId, state.isRunning]);

  const abort = useCallback(() => {
    handleRef.current?.abort();
    setState((s) => ({ ...s, isRunning: false, finishedAt: Date.now() }));
    pushLog({ level: "warn", message: "Lote abortado pelo usuário" });
  }, [pushLog]);

  const reset = useCallback(() => {
    handleRef.current?.abort();
    setState(emptyState());
  }, []);

  const regenerateSlot = useCallback(
    async (slotIndex: number) => {
      const batchId = state.batchId;
      if (!batchId) {
        pushLog({ level: "error", message: "Sem lote ativo para regerar" });
        return;
      }
      // optimistic: marca como processing imediatamente
      setState((s) => {
        const slots = new Map(s.slots);
        const prev = slots.get(slotIndex);
        slots.set(slotIndex, {
          ...prev,
          index: slotIndex,
          status: "processing",
          error: undefined,
        });
        const counts = countSlots(slots, s.total);
        return { ...s, slots, ...counts };
      });
      pushLog({
        level: "info",
        message: `Regerando slot #${String(slotIndex + 1).padStart(2, "0")}…`,
      });
      try {
        const r = await regenerateSlotApi({ batchId, slotIndex });
        setState((s) => {
          const slots = new Map(s.slots);
          const prev = slots.get(slotIndex);
          slots.set(slotIndex, {
            ...prev,
            index: slotIndex,
            status: "done",
            imageUrl: r.imageUrl,
            variation: r.variation || prev?.variation,
            error: undefined,
          });
          const counts = countSlots(slots, s.total);
          return { ...s, slots, ...counts };
        });
        pushLog({
          level: "success",
          message: `Slot #${String(slotIndex + 1).padStart(2, "0")} regerado`,
        });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        const code = (e as { code?: string }).code;
        setState((s) => {
          const slots = new Map(s.slots);
          const prev = slots.get(slotIndex);
          slots.set(slotIndex, {
            ...prev,
            index: slotIndex,
            status: "error",
            error: message,
          });
          const counts = countSlots(slots, s.total);
          return { ...s, slots, ...counts };
        });
        pushLog({
          level: "error",
          message: `Slot #${String(slotIndex + 1).padStart(2, "0")} falhou ao regerar: ${message}`,
          meta: { code },
        });
        throw e;
      }
    },
    [state.batchId, pushLog],
  );

  // Realtime fallback: se SSE silenciar, ainda atualizamos o grid via DB.
  useBatchRealtime(state.batchId, (row) => {
    setState((s) => {
      const slots = new Map(s.slots);
      const evt: BatchSlotEvent = {
        index: row.slot_index,
        status: (row.status as CreativeStatus) || "queued",
        imageUrl: row.image_url || undefined,
        variation: row.variation || undefined,
        error: row.error_message || undefined,
      };
      const prev = slots.get(row.slot_index);
      // Anti-regressão: terminal (done/error) não volta para queued/processing
      // exceto quando o usuário explicitamente regerou (status local = processing
      // E imageUrl no realtime IGUAL à anterior = evento atrasado, ignorar).
      if (prev) {
        const wasTerminal = prev.status === "done" || prev.status === "error";
        const incomingTerminal = evt.status === "done" || evt.status === "error";
        // 1. Se local é "processing" (regeração em curso) e incoming é terminal antigo
        //    com mesma imageUrl, ignora — é eco do estado pré-regeneração.
        if (
          prev.status === "processing" &&
          incomingTerminal &&
          evt.status === "done" &&
          evt.imageUrl &&
          prev.imageUrl === evt.imageUrl
        ) {
          return s;
        }
        // 2. Se local é terminal e incoming é não-terminal SEM dados novos, ignora.
        if (wasTerminal && !incomingTerminal && !evt.imageUrl) {
          return s;
        }
      }
      slots.set(row.slot_index, { ...prev, ...evt });
      const counts = countSlots(slots, s.total);
      return { ...s, slots, ...counts };
    });
  });

  const slotsArr = useMemo(
    () => Array.from(state.slots.values()).sort((a, b) => a.index - b.index),
    [state.slots],
  );

  return { state, slots: slotsArr, start, abort, reset, regenerateSlot };
}

function emptyState(): BatchState {
  return {
    batchId: null,
    total: 0,
    slots: new Map(),
    done: 0,
    failed: 0,
    processing: 0,
    queued: 0,
    isRunning: false,
    errorMessage: null,
    errorCode: null,
    startedAt: null,
    finishedAt: null,
    logs: [],
  };
}

function countSlots(slots: Map<number, BatchSlotEvent>, total: number) {
  let done = 0,
    failed = 0,
    processing = 0;
  for (const s of slots.values()) {
    if (s.status === "done") done++;
    else if (s.status === "error") failed++;
    else if (s.status === "processing") processing++;
  }
  const accounted = done + failed + processing;
  const queued = Math.max(0, total - accounted);
  return { done, failed, processing, queued };
}
