/**
 * Painel de logs do lote — feedback "anti black-box".
 * Mostra cada evento (start, processing, done, error, complete, abort)
 * em ordem cronológica reversa, com timestamp relativo, ícone e cor.
 *
 * Props vêm direto do BatchState.logs do useAceleraBatch.
 */

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Info,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Activity,
} from "lucide-react";
import type { BatchLogEntry, BatchLogLevel } from "@/lib/acelera-api";

interface Props {
  logs: BatchLogEntry[];
  isRunning: boolean;
}

const LEVEL_STYLES: Record<
  BatchLogLevel,
  { color: string; bg: string; icon: typeof Info }
> = {
  info: { color: "text-sky-300", bg: "bg-sky-500/10", icon: Info },
  success: { color: "text-emerald-300", bg: "bg-emerald-500/10", icon: CheckCircle2 },
  warn: { color: "text-amber-300", bg: "bg-amber-500/10", icon: AlertTriangle },
  error: { color: "text-red-300", bg: "bg-red-500/10", icon: XCircle },
};

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  if (diff < 1000) return "agora";
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s atrás`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}min atrás`;
  return new Date(ts).toLocaleTimeString("pt-BR");
}

export function BatchEventLog({ logs, isRunning }: Props) {
  const [expanded, setExpanded] = useState(true);

  // ordem cronológica reversa (mais novo no topo)
  const ordered = useMemo(() => [...logs].reverse(), [logs]);

  const lastError = useMemo(() => ordered.find((l) => l.level === "error"), [ordered]);

  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/60 backdrop-blur">
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:bg-white/5"
      >
        <div className="flex items-center gap-2">
          <Activity
            className={`size-3.5 ${isRunning ? "text-amber-300" : "text-white/40"} ${
              isRunning ? "animate-pulse" : ""
            }`}
          />
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-white/70">
            Logs em tempo real
          </span>
          <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[9px] text-white/50">
            {logs.length}
          </span>
          {lastError && !expanded && (
            <span className="ml-2 truncate text-[10px] text-red-300">
              ⚠ {lastError.message.slice(0, 60)}
            </span>
          )}
        </div>
        {expanded ? (
          <ChevronUp className="size-3.5 text-white/40" />
        ) : (
          <ChevronDown className="size-3.5 text-white/40" />
        )}
      </button>

      {expanded && (
        <div className="border-t border-white/5">
          {ordered.length === 0 ? (
            <div className="px-3 py-4 text-center font-mono text-[10px] text-white/30">
              Nenhum evento ainda — inicie um lote para ver os logs.
            </div>
          ) : (
            <ul
              className="max-h-56 overflow-y-auto p-2"
              role="log"
              aria-live="polite"
              aria-relevant="additions"
            >
              {ordered.map((log, i) => {
                const styles = LEVEL_STYLES[log.level];
                const Icon = styles.icon;
                return (
                  <li
                    key={`${log.ts}-${i}`}
                    className={`flex items-start gap-2 rounded-md px-2 py-1.5 text-[11px] ${
                      i === 0 ? styles.bg : ""
                    }`}
                  >
                    <Icon className={`mt-0.5 size-3 shrink-0 ${styles.color}`} />
                    <span className="flex-1 leading-snug text-white/80">{log.message}</span>
                    <span className="shrink-0 font-mono text-[9px] text-white/40">
                      {relativeTime(log.ts)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
