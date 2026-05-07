import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
 import { ExternalLink, Image as ImageIcon, Film, Sparkles, Zap, AlertCircle, Info, Landmark, UserCheck, TrendingUp as TrendingUpIcon, ArrowRight } from "lucide-react";
 import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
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

const getImpactIcon = (level?: string) => {
  switch (level) {
    case 'financeiro': return <Landmark className="size-3 text-emerald-500" />;
    case 'reputacional': return <UserCheck className="size-3 text-purple-500" />;
    case 'estrategico': return <TrendingUpIcon className="size-3 text-indigo-500" />;
    default: return <Zap className="size-3 text-amber-500" />;
  }
};

export function TrendCard({ trend, makeConnected, onTransform }: Props) {
   const navigate = useNavigate();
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

       {/* Diagnóstico Consistente */}
       {(trend as any).analysis_payload && (
         <div className="mt-4 pt-3 border-t border-border/50 space-y-2.5">
           <div className="flex items-start gap-2">
             <AlertCircle className="size-3.5 text-rose-500 shrink-0 mt-0.5" />
             <div className="space-y-1">
               <p className="text-[11px] font-bold leading-tight">{(trend as any).analysis_payload.problem}</p>
               <div className="flex items-start gap-1 bg-muted/30 p-1.5 rounded-sm border border-muted/50">
                 <div className="mt-0.5">{getImpactIcon((trend as any).analysis_payload.impactLevel)}</div>
                 <p className="text-[10px] text-muted-foreground leading-tight italic">
                   <span className="font-bold text-[9px] uppercase not-italic">Impacto:</span> {(trend as any).analysis_payload.impact}
                 </p>
               </div>
             </div>
           </div>
 
           {/* DNA & Strategic Scores */}
           <div className="grid grid-cols-2 gap-2">
             {(trend as any).analysis_payload.dna_filter_status && (
               <Badge className={cn(
                 "text-[9px] font-bold uppercase",
                 (trend as any).analysis_payload.dna_filter_status === 'approved' ? "bg-emerald-600" :
                 (trend as any).analysis_payload.dna_filter_status === 'warning' ? "bg-amber-600" : "bg-red-600"
               )}>
                 DNA: {(trend as any).analysis_payload.dna_filter_status}
               </Badge>
             )}
             <div className="flex justify-between items-center bg-indigo-50/50 dark:bg-indigo-950/20 px-1.5 py-0.5 rounded border border-indigo-100/50">
               <span className="text-[8px] font-bold text-indigo-600 uppercase">Match</span>
               <span className="text-[10px] font-black text-indigo-600">{Math.round((trend as any).analysis_payload.matchScore || 0)}%</span>
             </div>
           </div>
 
           <div className="grid grid-cols-3 gap-1 py-1 border-y border-border/30">
             <div className="text-center">
               <p className="text-[7px] text-muted-foreground uppercase font-black">Nicho</p>
               <p className="text-[9px] font-bold text-indigo-600">{Math.round((trend as any).analysis_payload.relevance_score || 0)}%</p>
             </div>
             <div className="text-center">
               <p className="text-[7px] text-muted-foreground uppercase font-black">Posicion.</p>
               <p className="text-[9px] font-bold text-indigo-600">{Math.round((trend as any).analysis_payload.compatibility_score || 0)}%</p>
             </div>
             <div className="text-center">
               <p className="text-[7px] text-muted-foreground uppercase font-black">Saturação</p>
               <p className="text-[9px] font-bold text-rose-600">{Math.round((trend as any).analysis_payload.saturation_score || 0)}%</p>
             </div>
           </div>
           
           {(trend as any).analysis_payload.reason && (
             <div className="bg-indigo-50/30 dark:bg-indigo-950/20 p-2 rounded border border-indigo-100/30">
               <p className="text-[10px] text-muted-foreground leading-tight italic">
                 <span className="font-bold uppercase not-italic text-indigo-500/70 mr-1 flex items-center gap-1">
                   <Info className="size-3" /> Explicação:
                 </span>
                 {(trend as any).analysis_payload.reason}
               </p>
             </div>
           )}
         </div>
       )}

      {trend.hook_idea && !((trend as any).analysis_payload) && (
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
                  onClick={async () => {
                    if (!makeConnected || trend.consumed) return;
                    const toastId = toast.loading("Enviando sinal para o Motor de Conteúdo...");
                    try {
                      const { useRevisaoHumanaStore } = await import("@/stores/revisaoHumanaStore");
                      const store = useRevisaoHumanaStore.getState();
                      
                      const result = await store.sendToReview({
                        sourceId: trend.id,
                        title: trend.title,
                        copy: [
                          `Título: ${trend.title}`,
                          "",
                          `Insight Intelligence: ${trend.summary || ""}`,
                          `Gancho sugerido: ${trend.hook_idea || ""}`,
                          "",
                          `Diagnóstico: ${((trend as any).analysis_payload?.reason) || ""}`,
                          `Keywords: ${trend.keywords.join(", ")}`,
                          `Fonte: ${trend.source_name} (${trend.source_url})`
                        ].join("\n"),
                        category: "Hype",
                        format: trend.suggested_format === 'feed' ? 'Instagram Feed' : (trend.suggested_format === 'reels' ? 'Reels' : 'Stories'),
                        prompt: `Gerar post a partir da vitrine de tendências: ${trend.title}. Resumo: ${trend.summary || ""}`
                      });

                      if (result.ok) {
                        toast.success("Rascunho preparado no Motor de Conteúdo!", { id: toastId });
                         navigate({
                           to: "/agenda/acelera-ia" as any,
                           search: { tab: 'drafts', draftId: result.item.id } as any
                         });
                      } else {
                        throw new Error("Falha ao criar rascunho.");
                      }
                    } catch (err) {
                      console.error("[TrendCard] Erro ao gerar post:", err);
                      toast.error("Não foi possível preparar o rascunho.", { id: toastId });
                    }
                  }}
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
