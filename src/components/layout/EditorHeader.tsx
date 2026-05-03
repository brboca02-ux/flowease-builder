import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
 import { Play, Sparkles, Bug, Edit3, Loader2, Lock } from "lucide-react";
 import { AccessControl } from "../auth/AccessControl";
import { useWorkflowStore } from "@/store/workflowStore";
import { useExecutionStore } from "@/store/executionStore";
import { ModeToggle } from "@/components/workflow/ModeToggle";
import { runWorkflow, saveWorkflow } from "@/lib/engine/executor.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const PRODUCTION_SUPPORTED = new Set(["rss", "openai", "webhook"]);

export function EditorHeader() {
  const workflowName = useWorkflowStore((s) => s.workflowName);
  const setWorkflowName = useWorkflowStore((s) => s.setWorkflowName);
  const isSimulating = useWorkflowStore((s) => s.isSimulating);
  const runSimulation = useWorkflowStore((s) => s.runSimulation);
  const proMode = useWorkflowStore((s) => s.proMode);
  const setProMode = useWorkflowStore((s) => s.setProMode);
  const nodes = useWorkflowStore((s) => s.nodes);
  const edges = useWorkflowStore((s) => s.edges);

  const mode = useExecutionStore((s) => s.mode);
  const setMode = useExecutionStore((s) => s.setMode);
  const isRunning = useExecutionStore((s) => s.isRunning);
  const startRun = useExecutionStore((s) => s.startRun);
  const finishRun = useExecutionStore((s) => s.finishRun);

  const runWorkflowFn = useServerFn(runWorkflow);
  const saveWorkflowFn = useServerFn(saveWorkflow);

  const [editing, setEditing] = useState(false);
  const titleClicks = useRef<number[]>([]);

  const unsupportedCount = nodes.filter(
    (n) => !PRODUCTION_SUPPORTED.has(n.data.type),
  ).length;

  const handleTitleClick = () => {
    const now = Date.now();
    titleClicks.current = [...titleClicks.current.filter((t) => now - t < 1000), now];
    if (titleClicks.current.length >= 3 && !proMode) {
      setProMode(true);
      titleClicks.current = [];
      toast("🎉 Modo Pro desbloqueado!", {
        description: "Você é nível ninja. Aproveite o canvas premium.",
        duration: 4000,
      });
    }
  };

  const handleSimulate = async () => {
    toast.info("▶ Simulando execução...", { duration: 1500 });
    await runSimulation();
    setTimeout(() => {
      toast.success("✅ Automação concluída!", {
        description: "Post criado como rascunho.",
        duration: 4000,
      });
    }, 100);
  };

  const handleRunReal = async () => {
    if (!nodes.length) {
      toast.error("Adicione pelo menos um nó antes de executar.");
      return;
    }
    try {
      // 1. Save workflow first to get an id
      toast.info("💾 Salvando workflow...", { duration: 1200 });
      const saveRes = await saveWorkflowFn({
        data: {
          name: workflowName,
          snapshot: { nodes: nodes as never, edges: edges as never },
        },
      });
      if (!saveRes.ok) {
        toast.error(`Falha ao salvar: ${saveRes.error}`);
        return;
      }

      // 2. Trigger real execution
      startRun(saveRes.workflowId);
      toast.info(
        mode === "production" ? "🚀 Executando em produção..." : "🧪 Rodando simulação real...",
        { duration: 2000 },
      );
      const result = await runWorkflowFn({
        data: { workflowId: saveRes.workflowId, mode },
      });

      if (!result.ok) {
        finishRun(null, null);
        toast.error(`❌ ${result.errorCode}`, { description: result.errorMessage, duration: 6000 });
        return;
      }

      finishRun(
        {
          status: result.status,
          durationMs: result.durationMs,
          stepCount: result.stepCount,
          errorSummary: result.errorSummary,
        },
        result.executionId,
      );

      if (result.status === "success") {
        toast.success(`✅ Concluído em ${result.durationMs}ms`, {
          description: `${result.stepCount} nó(s) executado(s) com sucesso.`,
        });
      } else {
        toast.error(`⚠️ Parou com erro: ${result.errorSummary ?? "ver histórico"}`, {
          duration: 6000,
        });
      }
    } catch (err) {
      finishRun(null, null);
      toast.error(`Falha na execução: ${(err as Error).message}`);
    }
  };

  const showProductionBanner = mode === "production";

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-[#1f2937] px-4 text-white">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleTitleClick}
          className="select-none text-xs font-bold uppercase tracking-wider text-white/70 transition-colors hover:text-white"
          title="Clique 3 vezes..."
        >
          AutoFlow Academy
        </button>
        <div className="h-5 w-px bg-white/20" />
        {editing ? (
          <Input
            autoFocus
            value={workflowName}
            onChange={(e) => setWorkflowName(e.target.value)}
            onBlur={() => setEditing(false)}
            onKeyDown={(e) => e.key === "Enter" && setEditing(false)}
            className="h-7 w-72 border-white/20 bg-white/10 text-white placeholder:text-white/50"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="group flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-medium text-white transition-colors hover:bg-white/10"
          >
            [ {workflowName} ]
            <Edit3 className="size-3 opacity-0 transition-opacity group-hover:opacity-70" />
          </button>
        )}
        {showProductionBanner && (
          <Badge className="border-0 bg-amber-500/20 text-amber-200">
            ⚠️ Beta — só RSS, OpenAI e Webhook executam de verdade
          </Badge>
        )}
      </div>

      <div className="flex items-center gap-2">
        <ModeToggle
          mode={mode}
          onChange={setMode}
          unsupportedCount={mode === "simulation" ? 0 : unsupportedCount}
        />

        <Badge
          className={cn(
            "border-0 font-medium",
            proMode
              ? "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white"
              : "bg-emerald-500/20 text-emerald-300",
          )}
        >
          <span
            className={cn(
              "mr-1.5 inline-block size-1.5 rounded-full",
              proMode ? "bg-fuchsia-200" : "bg-emerald-400",
            )}
          />
          {proMode ? "✨ Modo Pro" : "Operacional"}
        </Badge>

         <AccessControl mode="disable">
           <Button
             size="sm"
             className="bg-emerald-600 text-white hover:bg-emerald-700"
             onClick={handleRunReal}
             disabled={isRunning || isSimulating}
           >
             {isRunning ? (
               <>
                 <Loader2 className="size-4 animate-spin" /> Executando...
               </>
             ) : (
               <>
                 <Play className="size-4" /> Executar
               </>
             )}
           </Button>
         </AccessControl>
 
         <AccessControl mode="disable">
           <Button
             size="sm"
             variant="ghost"
             className="text-white hover:bg-white/10 hover:text-white"
             onClick={handleSimulate}
             disabled={isSimulating || isRunning}
           >
             <Sparkles className="size-4" />
             {isSimulating ? "Simulando..." : "Animar (UI)"}
           </Button>
         </AccessControl>
 
         <AccessControl mode="disable">
           <Button
             size="sm"
             variant="outline"
             className="border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
             onClick={() =>
               toast("🐞 Modo Debug", {
                 description: "Clique no ícone de bug em cada nó para inspecionar input/output.",
               })
             }
           >
             <Bug className="size-4" /> Debug
           </Button>
         </AccessControl>
      </div>
    </header>
  );
}
