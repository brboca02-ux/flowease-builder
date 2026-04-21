// Topological sort for workflow nodes. Returns nodes in execution order.
// Detects cycles — throws if found.

export interface SortableNode {
  id: string;
}
export interface SortableEdge {
  source: string;
  target: string;
}

export class CycleDetectedError extends Error {
  constructor(public readonly cycleNodes: string[]) {
    super(`Cycle detected in workflow: ${cycleNodes.join(" → ")}`);
    this.name = "CycleDetectedError";
  }
}

export function topologicalSort<N extends SortableNode>(
  nodes: N[],
  edges: SortableEdge[],
): N[] {
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  const byId = new Map<string, N>();

  for (const n of nodes) {
    inDeg.set(n.id, 0);
    adj.set(n.id, []);
    byId.set(n.id, n);
  }
  for (const e of edges) {
    if (!byId.has(e.source) || !byId.has(e.target)) continue;
    adj.get(e.source)!.push(e.target);
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
  }

  const queue: string[] = [];
  inDeg.forEach((d, id) => {
    if (d === 0) queue.push(id);
  });

  const ordered: N[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    ordered.push(byId.get(id)!);
    for (const t of adj.get(id) ?? []) {
      const nd = (inDeg.get(t) ?? 1) - 1;
      inDeg.set(t, nd);
      if (nd === 0) queue.push(t);
    }
  }

  if (ordered.length !== nodes.length) {
    const remaining = nodes.filter((n) => !ordered.find((o) => o.id === n.id));
    throw new CycleDetectedError(remaining.map((r) => r.id));
  }
  return ordered;
}
