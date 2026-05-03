import { useState } from "react";
 import { Sparkles, Loader2, X, Wand2, Lock } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useWorkflowStore, type AppNode, type AppNodeType } from "@/store/workflowStore";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import type { Edge } from "@xyflow/react";

interface AINodeOut {
  id: string;
  type: AppNodeType;
  title: string;
  subtitle: string;
  x: number;
  y: number;
}
interface AIEdgeOut {
  id: string;
  source: string;
  target: string;
}
interface AIResponse {
  workflowName: string;
  nodes: AINodeOut[];
  edges: AIEdgeOut[];
}

const EXAMPLES = [
  "Toda manhã pega notícias de tech, resume com IA e posta no Instagram",
  "Webhook recebe lead, salva na planilha e cria post no WordPress",
  "Monitora Pinterest, gera caption com IA e agenda no Buffer",
];

export function AICopilotPanel() {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const loadTemplate = useWorkflowStore((s) => s.loadTemplate);

  const generate = async (text: string) => {
    if (text.trim().length < 5) {
      toast.error("Descreva o fluxo com mais detalhes");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke<AIResponse>(
        "ai-copilot",
        { body: { prompt: text } },
      );
      if (error) throw error;
      if (!data?.nodes?.length) throw new Error("IA não gerou nós");

      const nodes: AppNode[] = data.nodes.map((n) => ({
        id: n.id,
        type: n.type === "socialPublisher" ? "socialPublisher" : "appNode",
        position: { x: n.x, y: n.y },
        data: { type: n.type, title: n.title, subtitle: n.subtitle, config: {} },
      }));
      const edges: Edge[] = data.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: "animated",
      }));

      loadTemplate(nodes, edges, data.workflowName ?? "Workflow IA");
      toast.success(`✨ Workflow gerado: ${nodes.length} nós conectados`);
      setOpen(false);
      setPrompt("");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Erro ao gerar";
      if (msg.includes("429")) toast.error("Muitas requisições. Aguarde.");
      else if (msg.includes("402"))
        toast.error("Créditos de IA esgotados", {
          description: "Adicione créditos em Settings → Workspace → Usage.",
        });
      else toast.error("Falha no IA Co-Pilot", { description: msg });
    } finally {
      setLoading(false);
    }
  };

   if (!open) {
     return (
       <AccessControl mode="disable" className="absolute right-4 top-4 z-30">
         <button
           type="button"
           onClick={() => setOpen(true)}
           className="flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-500/30 transition-all hover:scale-105 hover:shadow-violet-500/50"
           title="Gerar workflow com IA"
         >
           <Sparkles className="size-4" />
           IA Co-Pilot
         </button>
       </AccessControl>
     );
   }

  return (
    <div className="absolute right-4 top-4 z-30 w-[380px] rounded-xl border border-violet-200 bg-white shadow-2xl shadow-violet-500/20">
      <div className="flex items-center justify-between border-b border-violet-100 bg-gradient-to-r from-violet-50 to-fuchsia-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white">
            <Wand2 className="size-3.5" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">IA Co-Pilot</p>
            <p className="text-[10px] text-muted-foreground">
              Descreva → workflow pronto
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-violet-100 hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="space-y-3 p-4">
        <Textarea
          autoFocus
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ex: Toda manhã, pegar notícias de IA, resumir com GPT e postar no Instagram via Buffer"
          className="min-h-[100px] resize-none border-violet-200 text-sm focus-visible:ring-violet-500"
          disabled={loading}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate(prompt);
          }}
        />

        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Exemplos
          </p>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setPrompt(ex)}
              disabled={loading}
              className="w-full rounded-md border border-violet-100 bg-violet-50/50 px-2.5 py-1.5 text-left text-[11px] text-foreground transition-colors hover:border-violet-300 hover:bg-violet-100 disabled:opacity-50"
            >
              {ex}
            </button>
          ))}
        </div>

        <Button
          onClick={() => generate(prompt)}
          disabled={loading || prompt.trim().length < 5}
          className="w-full bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white hover:from-violet-700 hover:to-fuchsia-700"
        >
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Gerando...
            </>
          ) : (
            <>
              <Sparkles className="size-4" /> Gerar Workflow
            </>
          )}
        </Button>
        <p className="text-center text-[10px] text-muted-foreground">
          ⌘ + Enter para gerar · substitui o canvas atual
        </p>
      </div>
    </div>
  );
}
