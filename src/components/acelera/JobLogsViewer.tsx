/**
 * JobLogsViewer — exibe creative_job_logs de um job específico.
 * Eventos comuns: job.queued, job.started, item.processing, item.done,
 * item.error, job.completed. Cada linha mostra timestamp + evento + payload
 * resumido. Usado dentro do histórico do Acelera IA.
 */
import { useCreativeJobLogs } from "@/lib/creative-jobs-api";
import { Shimmer } from "@/components/ui/shimmer";
import { AlertTriangle, CheckCircle2, Loader2, Clock } from "lucide-react";

function eventIcon(event: string) {
  if (event.includes("error") || event.includes("failed")) {
    return <AlertTriangle className="size-3 text-destructive" />;
  }
  if (event.includes("done") || event.includes("completed") || event.includes("success")) {
    return <CheckCircle2 className="size-3 text-emerald-500" />;
  }
  if (event.includes("processing") || event.includes("started")) {
    return <Loader2 className="size-3 text-blue-500" />;
  }
  return <Clock className="size-3 text-muted-foreground" />;
}

function formatPayload(payload: Record<string, unknown>): string {
  const keys = Object.keys(payload).filter(
    (k) => payload[k] !== null && payload[k] !== "",
  );
  if (keys.length === 0) return "";
  return keys
    .slice(0, 4)
    .map((k) => {
      const v = payload[k];
      const str =
        typeof v === "string"
          ? v.length > 50
            ? v.slice(0, 50) + "…"
            : v
          : JSON.stringify(v);
      return `${k}=${str}`;
    })
    .join(" · ");
}

export function JobLogsViewer({
  jobId,
  isActive = true,
}: {
  jobId: string | null;
  /**
   * Quando false, desativa polling de 5s e mantém os logs em cache "infinito"
   * (jobs concluídos não geram mais eventos).
   */
  isActive?: boolean;
}) {
  const { data: logs = [], isLoading, isError, error } = useCreativeJobLogs(
    jobId,
    { isActive },
  );

  if (!jobId) return null;

  if (isLoading) {
    return (
      <div className="space-y-1.5 p-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Shimmer key={i} className="h-4 w-full" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
        Falha ao carregar logs: {error instanceof Error ? error.message : "erro"}
      </div>
    );
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-md border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
        Nenhum evento registrado para este job.
      </div>
    );
  }

  return (
    <ol
      className="max-h-80 space-y-1 overflow-auto rounded-md border border-border bg-muted/20 p-2 font-mono text-[11px]"
      aria-label="Logs do job"
    >
      {logs.map((log) => {
        const ts = new Date(log.created_at).toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
        const summary = formatPayload(
          (log.payload ?? {}) as Record<string, unknown>,
        );
        return (
          <li
            key={log.id}
            className="flex items-start gap-2 rounded px-1.5 py-1 hover:bg-background/60"
          >
            <span className="mt-0.5 shrink-0">{eventIcon(log.event)}</span>
            <span className="shrink-0 text-muted-foreground">{ts}</span>
            <span className="shrink-0 font-bold text-foreground">{log.event}</span>
            {summary && (
              <span className="truncate text-muted-foreground" title={summary}>
                {summary}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
