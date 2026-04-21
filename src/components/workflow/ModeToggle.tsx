// Production / Simulation toggle for the editor header.
// Production is in beta — only RSS, OpenAI and Webhook nodes execute for real.
import { Beaker, Rocket, Lock } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type ExecutionMode = "simulation" | "production";

interface ModeToggleProps {
  mode: ExecutionMode;
  onChange: (mode: ExecutionMode) => void;
  hasDemoNodes?: boolean;
  unsupportedCount?: number;
}

export function ModeToggle({
  mode,
  onChange,
  hasDemoNodes = false,
  unsupportedCount = 0,
}: ModeToggleProps) {
  const productionBlocked = hasDemoNodes || unsupportedCount > 0;

  const blockReason = hasDemoNodes
    ? "Workflow tem nós em modo de teste (demo). Configure credenciais reais para executar em produção."
    : unsupportedCount > 0
      ? `${unsupportedCount} nó(s) ainda não suportam execução real (ex: Buffer, Sheets). Apenas RSS, OpenAI e Webhook rodam em produção.`
      : null;

  return (
    <TooltipProvider delayDuration={150}>
      <div
        role="tablist"
        aria-label="Modo de execução"
        className="flex items-center rounded-lg border border-white/15 bg-white/5 p-0.5 text-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "simulation"}
          onClick={() => onChange("simulation")}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors",
            mode === "simulation"
              ? "bg-white/15 text-white shadow-sm"
              : "text-white/60 hover:text-white",
          )}
        >
          <Beaker className="size-3.5" />
          Simulação
        </button>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "production"}
              disabled={productionBlocked}
              onClick={() => !productionBlocked && onChange("production")}
              className={cn(
                "flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors",
                productionBlocked && "cursor-not-allowed opacity-50",
                !productionBlocked && mode === "production"
                  ? "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-sm"
                  : !productionBlocked
                    ? "text-white/60 hover:text-white"
                    : "text-white/40",
              )}
            >
              {productionBlocked ? <Lock className="size-3.5" /> : <Rocket className="size-3.5" />}
              Produção
              <span className="ml-0.5 rounded bg-amber-500/20 px-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                beta
              </span>
            </button>
          </TooltipTrigger>
          {blockReason && (
            <TooltipContent side="bottom" className="max-w-xs">
              <p className="text-xs">⚠️ {blockReason}</p>
            </TooltipContent>
          )}
          {!blockReason && (
            <TooltipContent side="bottom" className="max-w-xs">
              <p className="text-xs">
                Execução real beta — apenas RSS, OpenAI e Webhook rodam de verdade.
              </p>
            </TooltipContent>
          )}
        </Tooltip>
      </div>
    </TooltipProvider>
  );
}
