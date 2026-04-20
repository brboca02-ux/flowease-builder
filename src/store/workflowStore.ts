import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  type Edge,
  type Node,
  type NodeChange,
  type EdgeChange,
  type Connection,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
} from "@xyflow/react";

export type AppNodeType =
  | "rss"
  | "schedule"
  | "webhook"
  | "pinterest"
  | "openai"
  | "googleSheets"
  | "buffer"
  | "wordpress"
  | "socialPublisher";

export interface AppNodeData extends Record<string, unknown> {
  type: AppNodeType;
  title: string;
  subtitle?: string;
  status?: string;
  config: Record<string, unknown>;
}

export type AppNode = Node<AppNodeData>;

interface DebugSample {
  input: Record<string, unknown>;
  output: Record<string, unknown>;
}

export interface WorkflowState {
  workflowName: string;
  nodes: AppNode[];
  edges: Edge[];
  selectedNodeId: string | null;
  isPinnedConfig: boolean;
  isSimulating: boolean;
  runningNodeId: string | null;
  proMode: boolean;
  debugNodeId: string | null;

  // actions
  setWorkflowName: (name: string) => void;
  onNodesChange: (changes: NodeChange<AppNode>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  addNodeAt: (type: AppNodeType, position: { x: number; y: number }) => void;
  selectNode: (id: string | null) => void;
  togglePinnedConfig: () => void;
  updateNodeConfig: (id: string, config: Record<string, unknown>) => void;
  loadTemplate: (nodes: AppNode[], edges: Edge[], name: string) => void;
  newWorkflow: () => void;
  runSimulation: () => Promise<void>;
  setProMode: (v: boolean) => void;
  setDebugNode: (id: string | null) => void;
  getDebugSample: (id: string) => DebugSample;
}

const seedNodes: AppNode[] = [
  {
    id: "n1",
    type: "appNode",
    position: { x: 60, y: 140 },
    data: {
      type: "rss",
      title: "Watch RSS Feed Items",
      subtitle: "news.seudominio.com",
      status: "Scheduled · Every 20 min",
      config: { url: "https://news.seudominio.com/rss", frequency: "20m", ignoreErrors: true },
    },
  },
  {
    id: "n2",
    type: "appNode",
    position: { x: 380, y: 140 },
    data: {
      type: "openai",
      title: "Create Completion (GPT-4)",
      subtitle: "Summarize News",
      config: {
        model: "gpt-4o-mini",
        prompt: "Resuma a notícia em 2 parágrafos engajantes.",
        temperature: 0.7,
        apiKey: "sk-demo-••••••••",
      },
    },
  },
  {
    id: "n3",
    type: "appNode",
    position: { x: 720, y: 140 },
    data: {
      type: "googleSheets",
      title: "Add Row to Sheet",
      subtitle: "Conteúdo Publicado",
      config: { sheetId: "1aBcD-demo-id", tab: "Posts", columns: "title,summary,status" },
    },
  },
  {
    id: "n4",
    type: "socialPublisher",
    position: { x: 1060, y: 140 },
    data: {
      type: "socialPublisher",
      title: "Create Post",
      subtitle: "Buffer → Instagram",
      config: { caption: "{{summary}}\n\n#automacao #conteudo", profile: "Instagram Business" },
    },
  },
];

const seedEdges: Edge[] = [
  { id: "e1-2", source: "n1", target: "n2", type: "animated" },
  { id: "e2-3", source: "n2", target: "n3", type: "animated" },
  { id: "e3-4", source: "n3", target: "n4", type: "animated" },
];

function topologicalOrder(nodes: AppNode[], edges: Edge[]): string[] {
  const inDeg = new Map<string, number>();
  const adj = new Map<string, string[]>();
  nodes.forEach((n) => {
    inDeg.set(n.id, 0);
    adj.set(n.id, []);
  });
  edges.forEach((e) => {
    adj.get(e.source)?.push(e.target);
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
  });
  const queue: string[] = [];
  inDeg.forEach((d, id) => {
    if (d === 0) queue.push(id);
  });
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    adj.get(id)?.forEach((t) => {
      const nd = (inDeg.get(t) ?? 1) - 1;
      inDeg.set(t, nd);
      if (nd === 0) queue.push(t);
    });
  }
  return order.length ? order : nodes.map((n) => n.id);
}

const debugSamples: Record<AppNodeType, DebugSample> = {
  rss: {
    input: { feedUrl: "https://news.seudominio.com/rss" },
    output: {
      title: "Lovable lança plataforma educacional de no-code",
      link: "https://news.seudominio.com/lovable-edu",
      pubDate: "2026-04-19T10:32:00Z",
      content: "A nova ferramenta promete democratizar a automação...",
    },
  },
  openai: {
    input: { article: "A nova ferramenta promete democratizar a automação..." },
    output: {
      summary:
        "Plataforma educacional revoluciona o no-code com cursos acessíveis e workflows visuais.",
      tokens: 142,
    },
  },
  googleSheets: {
    input: { row: { title: "Lovable lança...", summary: "Plataforma educacional..." } },
    output: { spreadsheetId: "1aBcD-demo-id", rowAdded: 47, status: "ok" },
  },
  buffer: {
    input: { caption: "Plataforma educacional...", media: "auto-generated.png" },
    output: { postId: "buf_demo_8821", scheduledFor: "2026-04-19T15:00:00Z", status: "draft" },
  },
  socialPublisher: {
    input: { caption: "Plataforma educacional...", network: "instagram" },
    output: { postId: "buf_ig_8821", platform: "Instagram", status: "draft" },
  },
  wordpress: {
    input: { title: "Lovable lança...", content: "..." },
    output: { postId: 314, status: "draft", url: "/blog/lovable-lanca" },
  },
  pinterest: {
    input: { board: "Inspirações" },
    output: { pinId: "pin_991", title: "Pin demo", image: "demo.jpg" },
  },
  schedule: {
    input: { cron: "*/20 * * * *" },
    output: { triggeredAt: "2026-04-19T10:40:00Z" },
  },
  webhook: {
    input: { method: "POST" },
    output: { body: { ok: true }, receivedAt: "2026-04-19T10:40:01Z" },
  },
};

export const useWorkflowStore = create<WorkflowState>()(
  persist(
    (set, get) => ({
      workflowName: "Workflow de Conteúdo Inteligente",
      nodes: seedNodes,
      edges: seedEdges,
      selectedNodeId: null,
      isPinnedConfig: false,
      isSimulating: false,
      runningNodeId: null,
      proMode: false,
      debugNodeId: null,

      setWorkflowName: (name) => set({ workflowName: name }),

      onNodesChange: (changes) =>
        set({ nodes: applyNodeChanges(changes, get().nodes) as AppNode[] }),

      onEdgesChange: (changes) => set({ edges: applyEdgeChanges(changes, get().edges) }),

      onConnect: (connection) =>
        set({ edges: addEdge({ ...connection, type: "animated" }, get().edges) }),

      addNodeAt: (type, position) => {
        const id = `n${Date.now()}`;
        const titleMap: Record<AppNodeType, { title: string; subtitle?: string }> = {
          rss: { title: "Watch RSS Feed Items", subtitle: "Novo feed" },
          schedule: { title: "Schedule", subtitle: "Every hour" },
          webhook: { title: "Webhook Trigger", subtitle: "POST endpoint" },
          pinterest: { title: "Watch Pinterest Pins", subtitle: "Board ID" },
          openai: { title: "Create Completion", subtitle: "GPT-4" },
          googleSheets: { title: "Add Row to Sheet", subtitle: "Untitled" },
          buffer: { title: "Create Post", subtitle: "Buffer" },
          wordpress: { title: "Create WP Post", subtitle: "WordPress" },
          socialPublisher: { title: "Create Post", subtitle: "Buffer → Instagram" },
        };
        const meta = titleMap[type];
        const newNode: AppNode = {
          id,
          type: type === "socialPublisher" ? "socialPublisher" : "appNode",
          position,
          data: { type, title: meta.title, subtitle: meta.subtitle, config: {} },
        };
        set({ nodes: [...get().nodes, newNode] });
      },

      selectNode: (id) => set({ selectedNodeId: id }),

      togglePinnedConfig: () => set({ isPinnedConfig: !get().isPinnedConfig }),

      updateNodeConfig: (id, config) =>
        set({
          nodes: get().nodes.map((n) =>
            n.id === id ? { ...n, data: { ...n.data, config: { ...n.data.config, ...config } } } : n,
          ),
        }),

      loadTemplate: (nodes, edges, name) =>
        set({ nodes, edges, workflowName: name, selectedNodeId: null }),

      newWorkflow: () =>
        set({
          nodes: [],
          edges: [],
          selectedNodeId: null,
          workflowName: "Untitled Workflow",
        }),

      runSimulation: async () => {
        const { nodes, edges } = get();
        if (!nodes.length) return;
        const order = topologicalOrder(nodes, edges);
        set({ isSimulating: true, runningNodeId: order[0] ?? null });
        for (let i = 0; i < order.length; i++) {
          set({ runningNodeId: order[i] });
          await new Promise((r) => setTimeout(r, 400));
        }
        await new Promise((r) => setTimeout(r, 100));
        set({ isSimulating: false, runningNodeId: null });
      },

      setProMode: (v) => set({ proMode: v }),
      setDebugNode: (id) => set({ debugNodeId: id }),
      getDebugSample: (id) => {
        const node = get().nodes.find((n) => n.id === id);
        if (!node) return { input: {}, output: {} };
        return debugSamples[node.data.type] ?? { input: {}, output: {} };
      },
    }),
    {
      name: "autoflow-workflow-v1",
      partialize: (state) => ({
        workflowName: state.workflowName,
        nodes: state.nodes,
        edges: state.edges,
        isPinnedConfig: state.isPinnedConfig,
        proMode: state.proMode,
      }),
    },
  ),
);
