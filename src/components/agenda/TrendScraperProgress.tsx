import { useEffect, useState } from "react";
import { Search, Brain, PenLine, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type ScrapeStage =
  | "idle"
  | "fetching"
  | "extracting"
  | "analyzing"
   | "generating"
   | "done"
   | "error"
   | "importing"
   | "resuming";

interface Props {
  stage: ScrapeStage;
  className?: string;
}

const STAGES: Array<{
  id: Exclude<ScrapeStage, "idle" | "error">;
  label: string;
  Icon: typeof Search;
  progress: number;
}> = [
  { id: "fetching", label: "Buscando conteúdo da página", Icon: Search, progress: 15 },
  { id: "extracting", label: "Extraindo informações relevantes", Icon: Brain, progress: 45 },
  { id: "analyzing", label: "Analisando ângulo estratégico", Icon: Brain, progress: 70 },
  { id: "generating", label: "Gerando rascunho estratégico", Icon: PenLine, progress: 95 },
  { id: "done", label: "Pronto", Icon: CheckCircle2, progress: 100 },
];

export function TrendScraperProgress({ stage, className }: Props) {
  const [showSlowHint, setShowSlowHint] = useState(false);
  const [stageStart, setStageStart] = useState(Date.now());

  useEffect(() => {
    if (stage === "idle" || stage === "done" || stage === "error") {
      setShowSlowHint(false);
      return;
    }
    setStageStart(Date.now());
    setShowSlowHint(false);
    const t = setTimeout(() => setShowSlowHint(true), 8_000);
    return () => clearTimeout(t);
  }, [stage]);

  if (stage === "idle" || stage === "error") return null;

  const current = STAGES.find((s) => s.id === stage) ?? STAGES[0];
  const currentIdx = STAGES.findIndex((s) => s.id === stage);
  const Icon = current.Icon;

  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Icon className={cn("size-4 text-primary", stage !== "done" && "animate-pulse")} />
        <span>{current.label}…</span>
        <span className="ml-auto tabular-nums text-xs text-muted-foreground">
          {current.progress}%
        </span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-primary/70 transition-all duration-700 ease-out"
          style={{ width: `${current.progress}%` }}
        />
      </div>

      <div className="flex items-center justify-between gap-1 text-[10px] uppercase tracking-wide text-muted-foreground">
        {STAGES.slice(0, 4).map((s, i) => (
          <span
            key={s.id}
            className={cn(
              "flex-1 text-center",
              i <= currentIdx ? "text-primary font-semibold" : "text-muted-foreground/60",
            )}
          >
            {s.label.split(" ")[0]}
          </span>
        ))}
      </div>

      {showSlowHint && stage !== "done" && (
        <p className="text-xs italic text-muted-foreground">
          Conteúdo mais complexo — aprofundando a análise para melhorar a qualidade.
        </p>
      )}
      {/* Stage start kept for future telemetry */}
      <span className="sr-only">stageStart {stageStart}</span>
    </div>
  );
}
