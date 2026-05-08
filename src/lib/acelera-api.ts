import { useEffect, useState, useCallback, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { handleSingleQuery } from "./supabase-utils";
import { toast } from "sonner";
import { logVisitorActivity } from "./visitor-audit";

// Tipos simplificados para o novo sistema
export type CreativeStatus = "pending" | "processing" | "completed" | "retry" | "failed" | "queued" | "done" | "error" | "cancelled";

export interface BatchSlotEvent {
  index: number;
  status: CreativeStatus;
  imageUrl?: string;
  variation?: string;
  error?: string;
  attempts?: number;
  provider?: string;
   resultContent?: any;
   jobId?: string;
   batchId?: string;
   promptHash?: string;
  errorCode?: string;
}

export interface BatchRequest {
  referenceImageUrl: string;
  basePrompt: string;
  productInfo: string;
  variations: string[];
  count: number;
  layoutSpec?: any;
  useAI?: boolean; // Novo campo
  setup?: any;    // Para passar os campos pain/offer
}

export type BatchLogLevel = "info" | "success" | "warn" | "error";
export interface BatchLogEntry {
  ts: number;
  level: BatchLogLevel;
  message: string;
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

const emptyState = (): BatchState => ({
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
});

export function useAceleraBatch() {
  const [state, setState] = useState<BatchState>(emptyState);
  
  const pushLog = useCallback((entry: Omit<BatchLogEntry, "ts">) => {
    setState((s) => ({
      ...s,
      logs: [...s.logs, { ...entry, ts: Date.now() }].slice(-100),
    }));
  }, []);

   // Trava anti-duplicação no nível do Hook
   const isCallInProgress = useRef(false);

   const start = useCallback(async (payload: BatchRequest & { draftId?: string }) => {
     if (isCallInProgress.current) {
       console.warn("[acelera-api] Chamada 'start' já em progresso.");
       return;
     }

     isCallInProgress.current = true;
     setState({ ...emptyState(), isRunning: true, total: payload.count, startedAt: Date.now() });
    pushLog({ level: "info", message: `Iniciando lote de ${payload.count} criativos (${payload.useAI ? 'com IA' : 'motor determinístico'})...` });

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;
      if (!user) throw new Error("Não foi possível iniciar sessão de visitante.");

      await logVisitorActivity({
        action: "generate_batch",
        resource_type: "batch",
        metadata: { count: payload.count, useAI: payload.useAI }
      });

      // 1. Verificação Preventiva de Rate Limit Interno
      const { data: canGenerate, error: limitErr } = await supabase.rpc('check_user_generation_limit', {
        p_user_id: user.id
      });
      
      if (limitErr) throw limitErr;
      if (!canGenerate) {
        throw new Error("Limite de geração atingido (max 5 batches/min). Aguarde um momento.");
      }

        // 2. Criar idempotency_key baseada no conteúdo completo (prompt + template + config) + user + timestamp (minuto)
        const setupKey = JSON.stringify({
          prompt: payload.basePrompt,
          template: payload.setup?.template_id,
          config: payload.setup?.render_config,
          visualMode: payload.setup?.visualMode
        });
        
        const enc = new TextEncoder().encode(setupKey);
       const hashBuffer = await crypto.subtle.digest("SHA-256", enc);
       const hashArray = Array.from(new Uint8Array(hashBuffer));
       const contentHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
       
       const timeBucket = Math.floor(Date.now() / 60000);
       const visualMode = payload.setup?.visualMode || "default";
       const count = payload.count || 1;
       const idempotency_key = `batch_${user.id}_${contentHash}_${visualMode}_c${count}_${timeBucket}`;

      const { data, error } = await supabase.functions.invoke("create-creative-batch", {
        body: {
          prompt: payload.basePrompt,
          referenceImageUrl: payload.referenceImageUrl,
          count: payload.count,
          variations: payload.variations,
          useAI: payload.useAI,
          setup: payload.setup,
          template_id: payload.setup?.template_id, // Passar template_id explicitamente se necessário
          render_config: payload.setup?.render_config,
          idempotency_key,
          draft_id: payload.draftId,
          user_id: user.id
        }
      });

      if (error) throw error;

      setState(s => ({ ...s, batchId: data.batchId }));
      pushLog({ level: "success", message: data.reused ? `Lote existente recuperado (idempotência).` : `Lote ${data.batchId} criado.` });
      
      if (!data.completedImmediately) {
        void supabase.functions.invoke("process-creative-jobs");
        pushLog({ level: "info", message: "Fila de processamento notificada." });
      } else {
        pushLog({ level: "success", message: "Geração instantânea concluída." });
      }

     } catch (err: any) {
       const msg = err.message || "Erro ao criar lote";
       setState(s => ({ ...s, isRunning: false, errorMessage: msg, errorCode: "CREATE_ERROR" }));
       pushLog({ level: "error", message: msg });
       toast.error("Erro na Esteira", { description: msg });
     } finally {
       isCallInProgress.current = false;
     }
   }, [pushLog]);


  // Real-time Subscription & Watchdog
  const lastWorkerCallRef = useRef<number>(0);

  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!state.batchId || !state.isRunning) return;

    // 0. Timeout de segurança (60-90s)
    if (!timeoutRef.current) {
      timeoutRef.current = window.setTimeout(() => {
        setState(s => {
          if (!s.isRunning) return s;
          pushLog({ level: "warn", message: "A geração está demorando mais que o esperado. Tente novamente." });
          return { ...s, isRunning: false, errorMessage: "Tempo limite atingido. Tente regerar os slots que falharam." };
        });
      }, 90000);
    }

    // 1. Initial Load & Refresh Logic
    const syncAll = async () => {
      const { data: batch } = await (supabase as any)
        .from("creative_batches")
        .select("*")
        .eq("id", state.batchId)
        .maybeSingle();

      const { data: jobs } = await (supabase as any)
        .from("creative_jobs")
        .select("*")
        .eq("batch_id", state.batchId);

      if (batch && jobs) {
        const refreshedJobs = await Promise.all(jobs.map(async (job: any) => {
          // Se a imagem é do bucket e pode ter expirado (URL assinada), regenerar
          if (job.image_url && job.image_url.includes('?token=') || (job.status === 'completed' || job.status === 'done')) {
            // Tenta identificar se é um path ou URL assinada
            // Se for URL assinada já completa, o ideal é regenerar se estiver perto de expirar ou sempre no reload
            // No nosso caso, como salvamos a URL assinada no banco (o que não é ideal), precisamos garantir que ela funcione.
            // O correto seria salvar o path. Como não quero mudar o schema agora, vou apenas garantir a atualização visual.
            
            // Tenta extrair o path se for uma URL do Supabase
            const bucket = "acelera-creatives";
            const match = job.image_url.match(new RegExp(`${bucket}/(.+?)\\?`));
            const path = match ? match[1] : null;
            
            if (path) {
              const { data: signed } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60 * 24);
              if (signed?.signedUrl) return { ...job, image_url: signed.signedUrl };
            }
          }
          return job;
        }));
        updateState(batch, refreshedJobs);
      }
    };

    const updateState = (batch: any, jobs: any[]) => {
      setState(s => {
        const now = Date.now();
        const newSlots = new Map(s.slots);
        jobs.forEach((job: any) => {
          let status = job.status as CreativeStatus;
          if (status === "completed" || (status as string) === "done") status = "done" as any;
          if (status === "failed" || (status as string) === "error") status = "error" as any;
          if (status === "pending" || (status as string) === "queued") status = "queued" as any;

          const existingSlot = s.slots.get(job.slot_index);
          
          newSlots.set(job.slot_index, {
            index: job.slot_index,
            status,
            imageUrl: job.image_url || ((status === "processing" || status === "error" || (status as string) === "failed") ? existingSlot?.imageUrl : undefined),
            variation: job.variation,
            error: job.error_message,
            resultContent: job.result_content || ((status === "processing" || status === "error" || (status as string) === "failed") ? existingSlot?.resultContent : undefined),
            jobId: job.id,
            batchId: job.batch_id,
            attempts: job.attempts,
            provider: job.provider,
            promptHash: job.layout_spec?.prompt_hash,
            errorCode: job.error_code
          } as any);
        });

        const done = batch.completed_jobs || 0;
        const failed = batch.failed_jobs || 0;
        const total = batch.total_jobs || 0;
        const isFinished = (done + failed >= total) && total > 0;

        const processingCount = jobs.filter((j: any) => j.status === "processing").length;
        const queuedCount = jobs.filter((j: any) => j.status === "pending" || j.status === "queued").length;

        if ((queuedCount > 0 || processingCount > 0) && (now - lastWorkerCallRef.current > 15000)) {
          lastWorkerCallRef.current = now;
          void supabase.functions.invoke("process-creative-jobs");
        }

        return {
          ...s,
          slots: newSlots,
          done,
          failed,
          processing: processingCount,
          queued: queuedCount,
          isRunning: !isFinished,
          finishedAt: isFinished ? (s.finishedAt || now) : null
        };
      });
    };

    syncAll();

    // 2. Real-time Subscription
    const channel = supabase
      .channel(`batch_${state.batchId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'creative_jobs',
          filter: `batch_id=eq.${state.batchId}`
        },
        () => syncAll() // Re-sync everything on any change to jobs
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'creative_batches',
          filter: `id=eq.${state.batchId}`
        },
        () => syncAll()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [state.batchId, state.isRunning]);

  const reset = useCallback(() => setState(emptyState()), []);
  const abort = useCallback(() => {
    setState(s => ({ ...s, isRunning: false }));
    pushLog({ level: "warn", message: "Geração interrompida." });
  }, [pushLog]);

  // Funções mock para compatibilidade com o componente UI existente
  const regenerateSlot = useCallback(async (idx: number) => {
    pushLog({ level: "info", message: `Slot ${idx} regerado (não implementado)` });
  }, [pushLog]);

  return { 
    state, 
    slots: Array.from(state.slots.values()), 
    start, 
    abort, 
    reset, 
   regenerateSlot,
   pushLog
  };
}

// Funções de compatibilidade para não quebrar outros arquivos
export async function uploadReferenceImage(file: File): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) throw new Error("Sessão inválida.");
  
  await logVisitorActivity({
    action: "storage_upload",
    resource_type: "storage",
    metadata: { filename: file.name, size: file.size }
  });

  const path = `${session.user.id}/refs/${Date.now()}-${file.name}`;
  const { error } = await supabase.storage.from("acelera-creatives").upload(path, file);
  if (error) throw error;

  const { data: pub } = supabase.storage.from("acelera-creatives").getPublicUrl(path);
  return pub.publicUrl;
}

export type Creative = any;
export type LayoutSpec = any;
