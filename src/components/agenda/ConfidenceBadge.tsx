import { ShieldCheck, ShieldAlert, ShieldX, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  score: number;
  source: "html_full" | "og_meta" | "ia_blind" | "cache" | string;
  className?: string;
}

export function ConfidenceBadge({ score, source, className }: Props) {
  const tier =
    score >= 75 ? "high" : score >= 40 ? "med" : "low";

  const tierConfig = {
    high: {
      label: "Alta",
      Icon: ShieldCheck,
      classes: "border-emerald-400/60 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
      dot: "bg-emerald-500",
    },
    med: {
      label: "Média",
      Icon: ShieldAlert,
      classes: "border-amber-400/60 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
      dot: "bg-amber-500",
    },
    low: {
      label: "Baixa",
      Icon: ShieldX,
      classes: "border-rose-400/60 bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300",
      dot: "bg-rose-500",
    },
  } as const;

  const cfg = tierConfig[tier];
  const sourceLabel: Record<string, string> = {
    html_full: "HTML completo",
    og_meta: "Apenas Open Graph",
    ia_blind: "IA cega (sem HTML)",
    cache: "Reutilizado do cache",
  };

  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-medium",
        cfg.classes,
        className,
      )}
      title={`Fonte: ${sourceLabel[source] ?? source}`}
    >
      {source === "cache" ? (
        <RefreshCw className="size-3.5" />
      ) : (
        <cfg.Icon className="size-3.5" />
      )}
      <span>Confiança: {cfg.label}</span>
      <span className="tabular-nums opacity-70">({score}/100)</span>
      <span className={cn("ml-1 inline-block size-1.5 rounded-full", cfg.dot)} />
    </div>
  );
}
