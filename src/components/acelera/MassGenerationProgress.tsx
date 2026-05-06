 import { CheckCircle2, Loader2, AlertCircle, Clock, Timer, Sparkles, RefreshCw } from "lucide-react";
 import { cn } from "@/lib/utils";
import { useEffect, useState } from "react";

interface Props {
  total: number;
  done: number;
  processing: number;
  queued: number;
  failed: number;
  isRunning: boolean;
  startedAt: number | null;
}

function formatETA(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const sec = Math.round(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const restSec = sec - min * 60;
  return `${min}m${restSec.toString().padStart(2, "0")}`;
}

export function MassGenerationProgress({
  total,
  done,
  processing,
  queued,
  failed,
  isRunning,
  startedAt,
  onRetryStuck,
}: Props & { onRetryStuck?: () => void }) {
  const finished = done + failed;
  const pct = total > 0 ? Math.round((finished / total) * 100) : 0;

  // ETA reativo: recalcula a cada 1s enquanto rodando
   const [now, setNow] = useState(() => Date.now());
   const [elapsedTime, setElapsedTime] = useState(0);
 
   useEffect(() => {
     if (!isRunning || !startedAt) {
       if (!isRunning && startedAt) {
         setElapsedTime(Math.round((Date.now() - startedAt) / 1000));
       }
       return;
     }
     const t = setInterval(() => {
       const currentNow = Date.now();
       setNow(currentNow);
       setElapsedTime(Math.round((currentNow - startedAt) / 1000));
     }, 1000);
     return () => clearInterval(t);
   }, [isRunning, startedAt]);
 

  const elapsed = startedAt ? now - startedAt : 0;
  const remaining = total - finished;
  const eta =
    isRunning && finished > 0 && remaining > 0
      ? Math.round((elapsed / finished) * remaining)
      : 0;

   const isLowImpact = total > 0 && done > 0 && done < total / 2;
   const isTakingTooLong = elapsedTime > 45 && finished < total;

  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 backdrop-blur">
       {(isRunning || isTakingTooLong) && (
         <div className={cn(
           "mb-3 flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5",
           isTakingTooLong ? "border-red-500/30 bg-red-500/5" : "border-amber-500/20 bg-amber-500/5 animate-pulse"
         )}>
           <div className="flex items-center gap-2">
             <Sparkles className={cn("size-3", isTakingTooLong ? "text-red-400" : "text-amber-400")} />
             <span className={cn("text-[10px] font-bold uppercase tracking-tight", isTakingTooLong ? "text-red-200" : "text-amber-200")}>
               {isTakingTooLong ? "Geração Lenta: Finalizando Composição..." : "Geração de Alto Impacto em Curso..."}
             </span>
           </div>
           <div className="flex items-center gap-1 font-mono text-[10px] font-bold text-white/50">
             <Timer className="size-3" />
             {elapsedTime}s
           </div>
         </div>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider">
          <span className="text-white/80">
            {finished}
            <span className="text-white/40">/{total}</span>
          </span>
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-300">
            <CheckCircle2 className="mr-0.5 inline size-3" />
            {done}
          </span>
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
            <Loader2 className={`mr-0.5 inline size-3 ${isRunning ? "animate-spin" : ""}`} />
            {processing}
          </span>
          <span className="rounded bg-white/5 px-1.5 py-0.5 text-white/40">
            <Clock className="mr-0.5 inline size-3" />
            {queued}
          </span>
          {failed > 0 && (
            <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-300">
              <AlertCircle className="mr-0.5 inline size-3" />
              {failed}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          {isRunning && eta > 0 && (
            <span className="flex items-center gap-1 font-mono text-[10px] text-white/50">
              <Timer className="size-3" /> ~{formatETA(eta)} restantes
            </span>
          )}
          <span className="font-mono text-xs font-black tabular-nums text-amber-300">{pct}%</span>
          {onRetryStuck && (finished < total) && (
            <button
              onClick={onRetryStuck}
              className="flex items-center gap-1 rounded bg-amber-500/10 px-2 py-1 text-[9px] font-bold text-amber-400 hover:bg-amber-500/20 transition-all border border-amber-500/20"
              title="Tentar novamente jobs que não iniciaram ou travaram"
            >
              <RefreshCw className="size-2.5" /> Reprocessar Travados
            </button>
          )}
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 shadow-[0_0_12px_rgba(212,175,55,0.6)] transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
