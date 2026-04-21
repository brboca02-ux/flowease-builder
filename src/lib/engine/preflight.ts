// Preflight check — runs before any execution. Blocks invalid workflows.
import type { SortableEdge, SortableNode } from "./topologicalSort";
import { topologicalSort, CycleDetectedError } from "./topologicalSort";
import type { ExecutionErrorCode } from "./errorCodes";

const TRIGGER_TYPES = new Set(["rss", "schedule", "webhook"]);
const PRODUCTION_SUPPORTED = new Set(["rss", "openai", "webhook"]);

export interface PreflightNode extends SortableNode {
  data: { type: string; config?: Record<string, unknown> };
}

export interface PreflightIssue {
  level: "error" | "warning";
  code: ExecutionErrorCode;
  nodeId?: string;
  message: string;
}

export interface PreflightResult {
  ok: boolean;
  issues: PreflightIssue[];
}

export function preflightCheck(
  nodes: PreflightNode[],
  edges: SortableEdge[],
  mode: "simulation" | "production",
): PreflightResult {
  const issues: PreflightIssue[] = [];

  if (nodes.length === 0) {
    issues.push({
      level: "error",
      code: "MISSING_CONFIG",
      message: "O workflow está vazio. Adicione pelo menos um nó.",
    });
    return { ok: false, issues };
  }

  // 1. cycle detection
  try {
    topologicalSort(nodes, edges);
  } catch (err) {
    if (err instanceof CycleDetectedError) {
      issues.push({
        level: "error",
        code: "CYCLE_DETECTED",
        message: `Ciclo detectado: ${err.cycleNodes.join(" → ")}`,
      });
    }
  }

  // 2. trigger required
  const hasTrigger = nodes.some((n) => TRIGGER_TYPES.has(n.data.type));
  if (!hasTrigger) {
    issues.push({
      level: "error",
      code: "ORPHAN_NODE",
      message: "O workflow precisa começar com um trigger (RSS, Schedule ou Webhook).",
    });
  }

  // 3. orphan nodes (no edges in/out)
  const connected = new Set<string>();
  edges.forEach((e) => {
    connected.add(e.source);
    connected.add(e.target);
  });
  if (nodes.length > 1) {
    nodes.forEach((n) => {
      if (!connected.has(n.id)) {
        issues.push({
          level: "warning",
          code: "ORPHAN_NODE",
          nodeId: n.id,
          message: `Nó "${n.id}" não está conectado a nada.`,
        });
      }
    });
  }

  // 4. production: only supported handlers
  if (mode === "production") {
    nodes.forEach((n) => {
      if (!PRODUCTION_SUPPORTED.has(n.data.type)) {
        issues.push({
          level: "error",
          code: "UNSUPPORTED_IN_PRODUCTION",
          nodeId: n.id,
          message: `Nó "${n.data.type}" só roda em simulação. Em produção apenas RSS, OpenAI e Webhook.`,
        });
      }
    });
  }

  // 5. basic config presence
  nodes.forEach((n) => {
    const cfg = n.data.config ?? {};
    if (n.data.type === "rss" && !cfg.url) {
      issues.push({
        level: "error",
        code: "MISSING_CONFIG",
        nodeId: n.id,
        message: `RSS: URL do feed obrigatória.`,
      });
    }
    if (n.data.type === "openai" && !cfg.prompt) {
      issues.push({
        level: "error",
        code: "MISSING_CONFIG",
        nodeId: n.id,
        message: `OpenAI: prompt obrigatório.`,
      });
    }
    if (n.data.type === "webhook" && !cfg.url) {
      issues.push({
        level: "warning",
        code: "MISSING_CONFIG",
        nodeId: n.id,
        message: `Webhook: URL ainda não configurada.`,
      });
    }
  });

  const ok = !issues.some((i) => i.level === "error");
  return { ok, issues };
}
