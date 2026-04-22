import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ExternalLink, Image as ImageIcon, Film, Sparkles, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TrendItem } from "@/lib/agenda-api";

interface Props {
  trend: TrendItem;
  makeConnected: boolean;
  onTransform: (trend: TrendItem) => void;
}

function formatRelative(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.floor(ms / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

function scoreColor(score: number): string {
  if (score >= 90) return "from-amber-400 via-amber-500 to-rose-500";
  if (score >= 70) return "from-emerald-400 via-lime-400 to-amber-400";
  if (score >= 40) return "from-sky-400 to-emerald-400";
  return "from-slate-400 to-slate-500";
}

const FORMAT_ICON = {
  feed: ImageIcon,
  reels: Film,
  story: Film,
} as const;

const FORMAT_LABEL = {
  feed: "Imagem (Feed)",
  reels: "Reels (9:16)",
  story: "Story",
} as const;

export function TrendCard({ trend, makeConnected, onTransform }: Props) {
  const isHype = trend.dopamine_score >= 90;
  const FormatIcon = FORMAT_ICON[trend.suggested_format];

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border bg-card p-4 shadow-sm transition-all hover:shadow-md",
        isHype
          ? "border-amber-400/60 ring-1 ring-amber-400/30 [box-shadow:0_0_24px_-8px_hsl(45_95%_55%/.45)]"
          : "border-border",
        trend.consumed && "opacity-60",
      )}
    >
      {isHype && (
        <span
          aria-hidden
          className="pointer-events-none absolute -inset-px rounded-xl bg-gradient-to-br from-amber-300/10 via-transparent to-rose-400/10"
        />
      )}

      <header className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="text-[10px] font-semibold uppercase tracking-wide">
            {trend.source_name}
          </Badge>
          <Badge variant="secondary" className="gap-1 text-[10px]">
            <Sparkles className="size-3" /> Intelligence Engine
          </Badge>
        </div>
        <div
          className={cn(
            "flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums",
            isHype
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              : "bg-muted text-muted-foreground",
          )}
        >
          {isHype ? "🔥" : "📈"} {trend.dopamine_score}
        </div>
      </header>

      <h3 className="mt-3 line-clamp-2 text-base font-semibold leading-snug text-foreground">
        {trend.title}
      </h3>

      {trend.summary && (
        <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{trend.summary}</p>
      )}

      {/* Dopamine score bar */}
      <div className="mt-3">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full bg-gradient-to-r", scoreColor(trend.dopamine_score))}
            style={{ width: `${trend.dopamine_score}%` }}
          />
        </div>
      </div>

      {trend.hook_idea && (
        <p className="mt-3 rounded-md border-l-2 border-primary/60 bg-primary/5 px-2 py-1.5 text-xs italic text-foreground/80">
          💡 {trend.hook_idea}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-1.5 py-0.5">
          <FormatIcon className="size-3" /> {FORMAT_LABEL[trend.suggested_format]}
        </span>
        {trend.keywords.slice(0, 3).map((k) => (
          <span key={k} className="rounded-md bg-muted/60 px-1.5 py-0.5">
            #{k.replace(/^#/, "")}
          </span>
        ))}
        <span className="ml-auto">há {formatRelative(trend.created_at)}</span>
      </div>

      <footer className="mt-4 flex items-center gap-2">
        <TooltipProvider delayDuration={200}>
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex-1">
                <Button
                  className="w-full gap-1.5"
                  size="sm"
                  disabled={!makeConnected || trend.consumed}
                  onClick={() => onTransform(trend)}
                >
                  <Zap className="size-3.5" />
                  {trend.consumed ? "Já transformada" : "Transformar em Post"}
                </Button>
              </span>
            </TooltipTrigger>
            {!makeConnected && (
              <TooltipContent>Configure a integração Make.com antes de gerar este post.</TooltipContent>
            )}
          </Tooltip>
        </TooltipProvider>
        <Button asChild variant="ghost" size="sm" className="text-xs">
          <a href={trend.source_url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5" />
            <span className="sr-only">Ver fonte</span>
          </a>
        </Button>
      </footer>
    </article>
  );
}
