import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Play, Sparkles, Bug, Edit3 } from "lucide-react";
import { useWorkflowStore } from "@/store/workflowStore";
import { notifyDemoMode } from "@/lib/demo-notify";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function EditorHeader() {
  const workflowName = useWorkflowStore((s) => s.workflowName);
  const setWorkflowName = useWorkflowStore((s) => s.setWorkflowName);
  const isSimulating = useWorkflowStore((s) => s.isSimulating);
  const runSimulation = useWorkflowStore((s) => s.runSimulation);
  const proMode = useWorkflowStore((s) => s.proMode);
  const setProMode = useWorkflowStore((s) => s.setProMode);

  const [editing, setEditing] = useState(false);
  const titleClicks = useRef<number[]>([]);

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
      </div>

      <div className="flex items-center gap-2">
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
          {proMode ? "✨ Modo Pro Ativado" : "Operacional"}
        </Badge>

        <Button
          size="sm"
          variant="ghost"
          className="text-white hover:bg-white/10 hover:text-white"
          onClick={() => notifyDemoMode("run")}
          disabled={isSimulating}
        >
          <Play className="size-4" /> Run Once
        </Button>

        <Button
          size="sm"
          className="bg-emerald-600 text-white hover:bg-emerald-700"
          onClick={handleSimulate}
          disabled={isSimulating}
        >
          <Sparkles className="size-4" />
          {isSimulating ? "Simulando..." : "Simular Execução"}
        </Button>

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
      </div>
    </header>
  );
}
