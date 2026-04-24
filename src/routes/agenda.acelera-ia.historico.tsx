/**
 * Histórico de jobs do Acelera IA.
 * - Lista os últimos 30 jobs com status/contadores/duração.
 * - Cada linha pode ser expandida para revelar os logs estruturados.
 * - Links: voltar para o painel, abrir o job na grade ao vivo.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Clock,
  History,
} from "lucide-react";
import { useCreativeJobsHistory, type CreativeJobRow } from "@/lib/creative-jobs-api";
import { QueryErrorState } from "@/components/agenda/QueryErrorState";
import { Shimmer } from "@/components/ui/shimmer";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

// Code splitting: o viewer só baixa quando o usuário expande uma linha.
const JobLogsViewer = lazy(() =>
  import("@/components/acelera/JobLogsViewer").then((m) => ({
    default: m.JobLogsViewer,
  })),
);

// Estados terminais não polling de logs.
const TERMINAL: CreativeJobRow["status"][] = [
  "completed",
  "failed",
  "cancelled",
  "partial_success",
];

export const Route = createFileRoute("/agenda/acelera-ia/historico")({
  head: () => ({
    meta: [
      { title: "Histórico — Acelera IA | AutoFlow" },
      {
        name: "description",
        content:
          "Histórico completo de jobs do Acelera IA com logs estruturados, duração e contadores por slot.",
      },
    ],
  }),
  component: HistoricoRoute,
  errorComponent: ({ error }) => (
    <QueryErrorState
      title="Erro ao carregar histórico"
      message={error.message}
      onRetry={() => window.location.reload()}
    />
  ),
});

function statusMeta(status: CreativeJobRow["status"]) {
  switch (status) {
    case "completed":
      return {
        label: "Concluído",
        icon: <CheckCircle2 className="size-3.5" />,
        cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
      };
    case "failed":
      return {
        label: "Falhou",
        icon: <AlertTriangle className="size-3.5" />,
        cls: "bg-destructive/15 text-destructive border-destructive/30",
      };
    case "processing":
      return {
        label: "Processando",
        icon: <Loader2 className="size-3.5 animate-spin" />,
        cls: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30",
      };
    case "partial_success":
      return {
        label: "Parcial",
        icon: <AlertTriangle className="size-3.5" />,
        cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
      };
    case "cancelled":
      return {
        label: "Cancelado",
        icon: <Clock className="size-3.5" />,
        cls: "bg-muted text-muted-foreground border-border",
      };
    default:
      return {
        label: status,
        icon: <Clock className="size-3.5" />,
        cls: "bg-muted text-muted-foreground border-border",
      };
  }
}

function durationLabel(job: CreativeJobRow): string {
  if (!job.started_at) return "—";
  const end = job.finished_at ? new Date(job.finished_at) : new Date();
  const ms = end.getTime() - new Date(job.started_at).getTime();
  if (ms < 1000) return `${ms}ms`;
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rs = s % 60;
  return `${m}m ${rs}s`;
}

function HistoricoRoute() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const { data: jobs = [], isLoading, isError, error, refetch } =
    useCreativeJobsHistory({ limit: 30 });

  return (
    <div className="min-h-full bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-6 text-white">
      <div className="mx-auto max-w-5xl">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 text-slate-950 shadow-[0_0_24px_-6px_rgba(212,175,55,0.7)]">
                <History className="size-5" />
              </div>
              <h1 className="font-mono text-xl font-black uppercase tracking-[0.18em] text-amber-200">
                Histórico
              </h1>
            </div>
            <p className="text-sm text-white/60">
              Auditoria completa dos lotes gerados pelo Acelera IA.
            </p>
          </div>
          <Link
            to="/agenda/acelera-ia"
            className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-amber-200 transition hover:bg-amber-500/20"
          >
            <ArrowLeft className="size-3.5" /> Voltar ao painel
          </Link>
        </header>

        {isLoading && (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Shimmer
                key={i}
                className="h-20 w-full rounded-lg bg-white/5"
              />
            ))}
          </div>
        )}

        {!isLoading && isError && (
          <QueryErrorState
            title="Erro ao carregar histórico"
            message={error instanceof Error ? error.message : undefined}
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && jobs.length === 0 && (
          <div className="grid place-items-center rounded-xl border border-amber-400/20 bg-amber-500/5 px-6 py-12 text-center">
            <Sparkles className="mb-3 size-8 text-amber-300" />
            <h2 className="text-base font-bold text-amber-100">
              Nenhum lote ainda
            </h2>
            <p className="mt-1 text-sm text-white/60">
              Quando você gerar criativos pelo Acelera IA, eles aparecerão aqui
              com logs detalhados.
            </p>
            <Link
              to="/agenda/acelera-ia"
              className="mt-4 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-950 transition hover:bg-amber-400"
            >
              Gerar primeiro lote
            </Link>
          </div>
        )}

        {!isLoading && !isError && jobs.length > 0 && (
          <ul className="space-y-2">
            {jobs.map((job) => {
              const meta = statusMeta(job.status);
              const isOpen = expanded === job.id;
              const total = job.total ?? 0;
              const done = job.done ?? 0;
              const failed = job.failed ?? 0;
              return (
                <li
                  key={job.id}
                  className="overflow-hidden rounded-lg border border-white/10 bg-white/[0.03] transition hover:border-amber-400/30"
                >
                  <button
                    onClick={() => setExpanded(isOpen ? null : job.id)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left"
                    aria-expanded={isOpen}
                  >
                    {isOpen ? (
                      <ChevronDown className="size-4 shrink-0 text-amber-300" />
                    ) : (
                      <ChevronRight className="size-4 shrink-0 text-white/50" />
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${meta.cls}`}
                    >
                      {meta.icon} {meta.label}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs text-white/80">
                          {job.id.slice(0, 8)}
                        </span>
                        <span className="text-xs text-white/40">
                          {formatDistanceToNow(new Date(job.created_at), {
                            addSuffix: true,
                            locale: ptBR,
                          })}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-white/60">
                        <span>
                          {done}/{total} prontos
                        </span>
                        {failed > 0 && (
                          <span className="text-red-300">
                            {failed} falharam
                          </span>
                        )}
                        <span>· {durationLabel(job)}</span>
                        {job.error_code && (
                          <span className="rounded bg-red-500/20 px-1.5 py-0 font-mono text-[9px] uppercase tracking-wider text-red-200">
                            {job.error_code}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden border-t border-white/10 bg-black/20 px-4 py-3"
                      >
                        {job.error_message && (
                          <div className="mb-2 rounded-md border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-[11px] text-red-200">
                            <strong className="font-bold">Erro:</strong>{" "}
                            {job.error_message}
                          </div>
                        )}
                        <Suspense
                          fallback={
                            <div className="space-y-1.5 p-3">
                              {Array.from({ length: 4 }).map((_, i) => (
                                <Shimmer key={i} className="h-4 w-full bg-white/5" />
                              ))}
                            </div>
                          }
                        >
                          <JobLogsViewer
                            jobId={job.id}
                            isActive={!TERMINAL.includes(job.status)}
                          />
                        </Suspense>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
