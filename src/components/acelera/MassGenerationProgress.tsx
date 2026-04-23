import { CheckCircle2, Loader2, AlertCircle, Clock } from "lucide-react";

interface Props {
  total: number;
  done: number;
  processing: number;
  queued: number;
  failed: number;
  isRunning: boolean;
}

export function MassGenerationProgress({ total, done, processing, queued, failed, isRunning }: Props) {
  const finished = done + failed;
  const pct = total > 0 ? Math.round((finished / total) * 100) : 0;

  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 backdrop-blur">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-3 font-mono text-[11px] font-bold uppercase tracking-wider">
          <span className="text-white/80">
            {finished}<span className="text-white/40">/{total}</span>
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
        <span className="font-mono text-xs font-black tabular-nums text-amber-300">{pct}%</span>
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
