/**
 * Resumo final do lote — exibido após terminar (sucesso, parcial ou falha).
 * Substitui o "black box" de "acabou e não sei o que fazer agora".
 *
 * Props:
 *  - total / done / failed: contagens finais
 *  - durationMs: duração total
 *  - onDownloadAll: baixa todas as imagens em ZIP/sequencial
 *  - onRetryFailed: re-roda apenas slots em erro
 *  - onNewBatch: reseta para o setup
 */

import { motion } from "framer-motion";
import { Trophy, AlertTriangle, RefreshCw, Download, Plus, Sparkles } from "lucide-react";

interface Props {
  total: number;
  done: number;
  failed: number;
  durationMs: number;
  onDownloadAll: () => void;
  onRetryFailed: () => void;
  onNewBatch: () => void;
  hasFailed: boolean;
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  const sec = Math.round(ms / 100) / 10;
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const restSec = Math.round(sec - min * 60);
  return `${min}min ${restSec}s`;
}

export function BatchSummary({
  total,
  done,
  failed,
  durationMs,
  onDownloadAll,
  onRetryFailed,
  onNewBatch,
  hasFailed,
}: Props) {
  const successRate = total > 0 ? Math.round((done / total) * 100) : 0;
  const isFullSuccess = failed === 0 && done > 0;
  const isFullFailure = done === 0 && failed > 0;

  const Icon = isFullSuccess ? Trophy : isFullFailure ? AlertTriangle : Sparkles;
  const tone = isFullSuccess
    ? {
        border: "border-emerald-400/40",
        glow: "shadow-[0_0_40px_-10px_rgba(16,185,129,0.5)]",
        text: "text-emerald-200",
        iconBg: "from-emerald-300 via-emerald-500 to-emerald-700 text-emerald-950",
      }
    : isFullFailure
      ? {
          border: "border-red-500/40",
          glow: "shadow-[0_0_40px_-10px_rgba(239,68,68,0.5)]",
          text: "text-red-200",
          iconBg: "from-red-300 via-red-500 to-red-700 text-red-950",
        }
      : {
          border: "border-amber-400/40",
          glow: "shadow-[0_0_40px_-10px_rgba(212,175,55,0.5)]",
          text: "text-amber-200",
          iconBg: "from-amber-300 via-amber-500 to-amber-700 text-amber-950",
        };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`rounded-2xl border ${tone.border} ${tone.glow} bg-slate-950/80 p-4 backdrop-blur`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div
          className={`grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${tone.iconBg}`}
        >
          <Icon className="size-6" />
        </div>

        <div className="flex-1">
          <h3 className={`font-mono text-sm font-black uppercase tracking-wider ${tone.text}`}>
            {isFullSuccess
              ? "Lote concluído com sucesso"
              : isFullFailure
                ? "Lote falhou completamente"
                : "Lote concluído com falhas parciais"}
          </h3>
          <p className="mt-1 text-xs text-white/60">
            <span className="font-bold text-white/90">{done}</span> de {total} criativos gerados (
            {successRate}%)
            {failed > 0 && (
              <>
                {" • "}
                <span className="font-bold text-red-300">{failed} falharam</span>
              </>
            )}
            {" • "}
            <span className="text-white/50">duração {formatDuration(durationMs)}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {done > 0 && (
            <button
              onClick={onDownloadAll}
              className="flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-xs font-bold text-white/90 transition hover:bg-white/15"
            >
              <Download className="size-3.5" />
              Baixar {done}
            </button>
          )}
          {hasFailed && (
            <button
              onClick={onRetryFailed}
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20"
            >
              <RefreshCw className="size-3.5" />
              Reprocessar {failed}
            </button>
          )}
          <button
            onClick={onNewBatch}
            className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-amber-600 px-3 py-2 text-xs font-bold text-slate-950 transition hover:brightness-110"
          >
            <Plus className="size-3.5" />
            Novo lote
          </button>
        </div>
      </div>
    </motion.div>
  );
}
