import { useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, Send, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { toast } from "sonner";

interface PublisherStats {
  scheduledDue: number;
  inTransit: number;
  sentLast24h: number;
  errorsLast24h: number;
  retrying: number;
  oldestDueIso: string | null;
}

async function fetchStats(): Promise<PublisherStats> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  // Buscamos campos mínimos para contar/agregar localmente
  const { data, error } = await supabase
    .from("instagram_posts")
    .select("status, scheduled_at, posted_at, retry_count, next_retry_at, updated_at")
    .or(
      `status.eq.in_transit,status.eq.scheduled,and(status.eq.posted,posted_at.gte.${since}),and(status.eq.error,updated_at.gte.${since})`,
    )
    .limit(500);

  if (error) throw error;

  const rows = data ?? [];
  const scheduledDue = rows.filter(
    (r) => r.status === "scheduled" && r.scheduled_at && r.scheduled_at <= nowIso,
  ).length;
  const inTransit = rows.filter((r) => r.status === "in_transit").length;
  const sentLast24h = rows.filter(
    (r) => r.status === "posted" && r.posted_at && r.posted_at >= since,
  ).length;
  const errorsLast24h = rows.filter(
    (r) => r.status === "error" && r.updated_at && r.updated_at >= since,
  ).length;
  const retrying = rows.filter(
    (r) => r.status === "scheduled" && r.retry_count > 0 && r.next_retry_at,
  ).length;

  const dueRows = rows
    .filter((r) => r.status === "scheduled" && r.scheduled_at && r.scheduled_at <= nowIso)
    .map((r) => r.scheduled_at!)
    .sort();
  const oldestDueIso = dueRows[0] ?? null;

  return { scheduledDue, inTransit, sentLast24h, errorsLast24h, retrying, oldestDueIso };
}

function formatRelative(iso: string | null): string {
  if (!iso) return "—";
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h}h`;
  return `há ${Math.floor(h / 24)}d`;
}

export function PublisherHealthCard() {
  const qc = useQueryClient();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["publisher-health"],
    queryFn: fetchStats,
    refetchInterval: 30_000,
  });

  const triggerMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/public/hooks/publish-due-posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as {
        ok: boolean;
        processed: number;
        sent: number;
        retried: number;
        errored: number;
      };
    },
    onSuccess: (result) => {
      toast.success(
        `Publisher disparado: ${result.sent} enviados, ${result.retried} para retry, ${result.errored} com erro`,
      );
      qc.invalidateQueries({ queryKey: ["publisher-health"] });
      qc.invalidateQueries({ queryKey: ["posts"] });
    },
    onError: (e) => {
      toast.error(`Falha ao disparar publisher: ${(e as Error).message}`);
    },
  });

  const summary = useMemo(() => data, [data]);

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Publisher (Vigia automático)
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Roda a cada 1 minuto. Envia posts vencidos para o Make.com com retry automático.
          </p>
        </div>
        <div className="flex gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isLoading}
            className="gap-1.5"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
          <Button
            size="sm"
            onClick={() => triggerMutation.mutate()}
            disabled={triggerMutation.isPending}
            className="gap-1.5"
          >
            {triggerMutation.isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
            Disparar agora
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat
          icon={<Clock className="size-4 text-amber-600" />}
          label="Vencidos na fila"
          value={summary?.scheduledDue ?? 0}
          tone={summary && summary.scheduledDue > 0 ? "warn" : "neutral"}
          hint={summary?.oldestDueIso ? `mais antigo ${formatRelative(summary.oldestDueIso)}` : undefined}
        />
        <Stat
          icon={<Send className="size-4 text-blue-600" />}
          label="Em trânsito"
          value={summary?.inTransit ?? 0}
          tone="neutral"
        />
        <Stat
          icon={<CheckCircle2 className="size-4 text-emerald-600" />}
          label="Enviados (24h)"
          value={summary?.sentLast24h ?? 0}
          tone="ok"
        />
        <Stat
          icon={<AlertTriangle className="size-4 text-destructive" />}
          label="Erros (24h)"
          value={summary?.errorsLast24h ?? 0}
          tone={summary && summary.errorsLast24h > 0 ? "error" : "neutral"}
          hint={summary && summary.retrying > 0 ? `${summary.retrying} em retry` : undefined}
        />
      </div>
    </Card>
  );
}

interface StatProps {
  icon: React.ReactNode;
  label: string;
  value: number;
  tone: "neutral" | "ok" | "warn" | "error";
  hint?: string;
}

function Stat({ icon, label, value, tone, hint }: StatProps) {
  const toneClass =
    tone === "ok"
      ? "border-emerald-500/30 bg-emerald-500/5"
      : tone === "warn"
        ? "border-amber-500/30 bg-amber-500/5"
        : tone === "error"
          ? "border-destructive/30 bg-destructive/5"
          : "border-border bg-muted/40";

  return (
    <div className={`rounded-lg border p-3 ${toneClass}`}>
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
      </div>
      <div className="mt-1 text-2xl font-bold">{value}</div>
      {hint && <div className="text-[10px] text-muted-foreground">{hint}</div>}
    </div>
  );
}
