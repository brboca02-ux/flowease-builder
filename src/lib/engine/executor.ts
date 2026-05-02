// Workflow execution orchestrator. Server-only.
// Loads workflow, runs preflight, executes nodes in topological order,
// records each step in execution_steps, and updates workflow_executions.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { topologicalSort } from "./topologicalSort";
import { preflightCheck, type PreflightNode } from "./preflight";
import { ExecutionError, type ExecutionErrorCode } from "./errorCodes";
import { handleSingleQuery } from "../supabase-utils";
import { executeRss } from "./handlers/rss";
import { executeOpenAI } from "./handlers/openai";
import { executeWebhook } from "./handlers/webhook";

type SupaClient = SupabaseClient<Database>;

interface WorkflowNode {
  id: string;
  type?: string;
  data: { type: string; title?: string; config?: Record<string, unknown> };
}
interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
}
interface Snapshot {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
}

export interface ExecuteOptions {
  workflowId: string;
  userId: string;
  mode: "simulation" | "production";
  supabase: SupaClient; // user-scoped client
  admin: SupaClient; // service-role client (for advisory locks + writes that bypass RLS edge cases)
}

export interface ExecuteResult {
  executionId: string;
  status: "success" | "partial" | "error";
  durationMs: number;
  stepCount: number;
  errorSummary?: string;
}

export async function executeWorkflow(opts: ExecuteOptions): Promise<ExecuteResult> {
  const { workflowId, userId, mode, supabase, admin } = opts;

  // 1. lock
  const { data: lockData, error: lockErr } = await admin.rpc("try_lock_workflow", {
    _workflow_id: workflowId,
  });
  if (lockErr) throw new Error(`Lock error: ${lockErr.message}`);
  if (lockData !== true) {
    throw new ExecutionError(
      "INTERNAL_ERROR",
      "Já existe uma execução em andamento para este workflow.",
    );
  }

  let executionId: string | undefined;
  try {
    // 2. load workflow
    const wfQuery = supabase
      .from("workflows")
      .select("snapshot")
      .eq("id", workflowId)
      .limit(1)
      .maybeSingle();

    const wf = (await handleSingleQuery<any>(wfQuery, {
      table: "workflows",
      operation: "select",
      filter: `id=${workflowId}`,
      origin: "executeWorkflow"
    }).catch((err: Error) => {
      throw new ExecutionError("INTERNAL_ERROR", `Erro ao carregar workflow: ${err.message}`);
    })) as any;

    if (!wf) throw new ExecutionError("INTERNAL_ERROR", "Workflow não encontrado.");
    const snap = wf.snapshot as unknown as Snapshot;

    // 3. preflight
    const preflight = preflightCheck(snap.nodes as PreflightNode[], snap.edges, mode);
    if (!preflight.ok) {
      const summary = preflight.issues
        .filter((i) => i.level === "error")
        .map((i) => i.message)
        .join("; ");
      throw new ExecutionError("MISSING_CONFIG", `Preflight: ${summary}`);
    }

    // 4. create execution row
    const startedAt = new Date();
    const execQuery = supabase
      .from("workflow_executions")
      .insert({
        workflow_id: workflowId,
        user_id: userId,
        mode,
        status: "running",
        started_at: startedAt.toISOString(),
        node_count: snap.nodes.length,
      })
      .select("id")
      .maybeSingle();

    const exec = (await handleSingleQuery<any>(execQuery, {
      table: "workflow_executions",
      operation: "insert",
      origin: "executeWorkflow"
    }).catch((err: Error) => {
      throw new ExecutionError("INTERNAL_ERROR", `Falha ao iniciar execução: ${err.message}`);
    })) as any;

    if (!exec) throw new ExecutionError("INTERNAL_ERROR", "Falha ao iniciar execução: nenhum ID retornado.");
    executionId = (exec as any).id as string;

    // 5. topological sort + run
    const ordered = topologicalSort(snap.nodes, snap.edges);
    const incoming = new Map<string, string[]>();
    snap.edges.forEach((e) => {
      const arr = incoming.get(e.target) ?? [];
      arr.push(e.source);
      incoming.set(e.target, arr);
    });
    const outputs = new Map<string, Record<string, unknown>>();
    let hasError = false;
    let firstErrorMsg: string | undefined;

    for (let i = 0; i < ordered.length; i++) {
      const node = ordered[i];
      const stepStart = Date.now();

      // Build upstream input from predecessors
      const preds = incoming.get(node.id) ?? [];
      const upstream: Record<string, unknown> =
        preds.length === 1
          ? { ...(outputs.get(preds[0]) ?? {}) }
          : preds.reduce<Record<string, unknown>>((acc, p) => {
              acc[p] = outputs.get(p) ?? {};
              return acc;
            }, {});

      // Insert step as running
      const stepQuery = supabase
        .from("execution_steps")
        .insert({
          execution_id: executionId!,
          user_id: userId,
          node_id: node.id,
          node_type: node.data.type,
          step_order: i,
          status: "running",
          input_payload: upstream as never,
          started_at: new Date().toISOString(),
        })
        .select("id")
        .maybeSingle();

      const stepRow = await handleSingleQuery<any>(stepQuery, {
        table: "execution_steps",
        operation: "insert",
        origin: "executeWorkflow:step"
      }).catch(err => {
        hasError = true;
        firstErrorMsg ??= `Falha ao registrar step: ${err.message}`;
        return null;
      });

      if (hasError || !stepRow) break;

      let output: Record<string, unknown> = {};
      let status: "success" | "error" | "empty_result" = "success";
      let errorCode: ExecutionErrorCode | null = null;
      let errorMessage: string | null = null;

      try {
        if (mode === "production") {
          output = (await runHandler(node)) as Record<string, unknown>;
          // RSS empty result is a special case
          if (
            node.data.type === "rss" &&
            Array.isArray((output as { items?: unknown[] }).items) &&
            (output as { items: unknown[] }).items.length === 0
          ) {
            status = "empty_result";
          }
        } else {
          // simulation: deterministic mock
          output = simulateNode(node, upstream);
        }
      } catch (err) {
        hasError = true;
        status = "error";
        if (err instanceof ExecutionError) {
          errorCode = err.code;
          errorMessage = err.message;
        } else {
          errorCode = "INTERNAL_ERROR";
          errorMessage = (err as Error).message;
        }
        firstErrorMsg ??= `${node.data.type}: ${errorMessage}`;
      }

      outputs.set(node.id, output);

      const finishedAt = new Date();
      await supabase
        .from("execution_steps")
        .update({
          status,
          output_payload: output as never,
          error_code: errorCode,
          error_message: errorMessage,
          finished_at: finishedAt.toISOString(),
          duration_ms: Date.now() - stepStart,
        })
        .eq("id", stepRow.id);

      if (status === "error") break;
    }

    // 6. finalize execution
    const finishedAt = new Date();
    const durationMs = finishedAt.getTime() - startedAt.getTime();
    const finalStatus: "success" | "partial" | "error" = hasError
      ? "error"
      : "success";

    await supabase
      .from("workflow_executions")
      .update({
        status: finalStatus,
        finished_at: finishedAt.toISOString(),
        duration_ms: durationMs,
        error_summary: firstErrorMsg ?? null,
      })
      .eq("id", executionId!);

    return {
      executionId: executionId!,
      status: finalStatus,
      durationMs,
      stepCount: ordered.length,
      errorSummary: firstErrorMsg,
    };
  } finally {
    await admin.rpc("unlock_workflow", { _workflow_id: workflowId });
  }
}

async function runHandler(node: WorkflowNode): Promise<Record<string, unknown>> {
  const cfg = (node.data.config ?? {}) as Record<string, unknown>;
  switch (node.data.type) {
    case "rss":
      return (await executeRss(cfg as never)) as unknown as Record<string, unknown>;
    case "openai":
      return (await executeOpenAI(cfg as never, {})) as unknown as Record<string, unknown>;
    case "webhook":
      return (await executeWebhook(cfg as never, {})) as unknown as Record<string, unknown>;
    default:
      throw new ExecutionError(
        "UNSUPPORTED_IN_PRODUCTION",
        `Nó "${node.data.type}" não roda em produção ainda.`,
      );
  }
}

function simulateNode(
  node: WorkflowNode,
  upstream: Record<string, unknown>,
): Record<string, unknown> {
  const t = node.data.type;
  if (t === "rss") {
    return {
      items: [
        {
          title: "[Simulado] Notícia exemplo",
          link: "https://example.com/news/1",
          content: "Conteúdo simulado para teste.",
          pubDate: new Date().toISOString(),
        },
      ],
      simulated: true,
    };
  }
  if (t === "openai") {
    return {
      text: "[Simulado] Resumo gerado pela IA com base na entrada.",
      tokensIn: 142,
      tokensOut: 38,
      simulated: true,
    };
  }
  if (t === "webhook") {
    return { status: 200, simulated: true, echoed: upstream };
  }
  return { simulated: true, type: t };
}
