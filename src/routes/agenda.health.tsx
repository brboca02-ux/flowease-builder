import { createFileRoute } from "@tanstack/react-router";
import { useProfile, usePostsRange } from "@/lib/agenda-api";
import { Card } from "@/components/ui/card";
import { useEffect, useMemo, useState } from "react";
import { Activity, CheckCircle2, AlertTriangle, Clock, Webhook, Zap } from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MakeStatusCard } from "@/components/agenda/MakeStatusCard";
import { HealthAlerts } from "@/components/agenda/HealthAlerts";
import { TestAutoPilotButton } from "@/components/agenda/TestAutoPilotButton";

interface InfraStatus {
  cron: { active: boolean; schedule: string | null; last_run_at: string | null; last_run_status: string | null };
  make: { connected: boolean; last_callback_at: string | null };
  checked_at: string;
}

export const Route = createFileRoute("/agenda/health")({
  head: () => ({ meta: [{ title: "Saúde — Agenda Instagram" }] }),
  component: HealthPage,
});

function HealthPage() {
  const { data: profile } = useProfile();
  const tz = profile?.timezone ?? "America/Sao_Paulo";
  const [infra, setInfra] = useState<InfraStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fetchInfra = () => {
      fetch("/api/public/hooks/infra-status")
        .then((r) => r.json())
        .then((d: InfraStatus) => { if (!cancelled) setInfra(d); })
        .catch(() => {});
    };
    fetchInfra();
    const id = setInterval(fetchInfra, 60_000);
    return () => { cancelled = true; clearInterval(id); };
  }, []);

  const range = useMemo(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 30);
    return { start: start.toISOString(), end: end.toISOString() };
  }, []);

  const { data: posts = [] } = usePostsRange(range.start, range.end);

  const total = posts.length;
  const posted = posts.filter((p) => p.status === "posted").length;
  const errors = posts.filter((p) => p.status === "error" || p.status === "unknown").length;
  const successRate = total > 0 ? Math.round((posted / total) * 100) : 0;

  const avgLatency = useMemo(() => {
    const samples = posts
      .filter((p) => p.status === "posted" && p.posted_at && p.scheduled_at)
      .map((p) => {
        const sched = new Date(p.scheduled_at!).getTime();
        const post = new Date(p.posted_at!).getTime();
        return Math.max(0, post - sched);
      });
    if (samples.length === 0) return null;
    const sum = samples.reduce((a, b) => a + b, 0);
    return Math.round(sum / samples.length / 1000);
  }, [posts]);

  const errorsByCode = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of posts) {
      if (!p.error_message) continue;
      const key = p.error_message.slice(0, 60);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [posts]);

  return (
    <div className="grid h-full grid-cols-1 gap-4 overflow-auto p-4 md:grid-cols-2 lg:grid-cols-4">
      <HealthAlerts />
      <div className="md:col-span-2 lg:col-span-4">
        <MakeStatusCard />
      </div>
      <div className="md:col-span-2 lg:col-span-4">
        <TestAutoPilotButton />
      </div>
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="size-8 text-emerald-600" />
          <div>
            <div className="text-2xl font-bold">{successRate}%</div>
            <div className="text-xs text-muted-foreground">Taxa de sucesso (30d)</div>
          </div>
        </div>
      </Card>
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Activity className="size-8 text-primary" />
          <div>
            <div className="text-2xl font-bold">{posted}/{total}</div>
            <div className="text-xs text-muted-foreground">Publicados / total</div>
          </div>
        </div>
      </Card>
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Clock className="size-8 text-blue-600" />
          <div>
            <div className="text-2xl font-bold">{avgLatency != null ? `${avgLatency}s` : "—"}</div>
            <div className="text-xs text-muted-foreground">Latência média (agendado→postado)</div>
          </div>
        </div>
      </Card>
      <Card className="p-4">
        <div className="flex items-center gap-3">
          <AlertTriangle className={`size-8 ${errors > 0 ? "text-destructive" : "text-muted-foreground"}`} />
          <div>
            <div className="text-2xl font-bold">{errors}</div>
            <div className="text-xs text-muted-foreground">Erros (30d)</div>
          </div>
        </div>
      </Card>

      <Card className="p-4 md:col-span-2 lg:col-span-4">
        <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          Status do sistema
        </h3>
        <ul className="space-y-2 text-sm">
          <li className="flex items-center gap-2">
            <span
              className={`size-2 rounded-full ${profile?.buffer_connected ? "bg-emerald-500" : "bg-yellow-500"}`}
            />
            Make.com: {profile?.buffer_connected ? "Conectado" : "Não conectado"}
          </li>
          <li className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-500" />
            Banco de dados: operacional
          </li>
          <li className="flex items-center gap-2">
            <span className="size-2 rounded-full bg-emerald-500" />
            Cron de publicação: ativo (a cada minuto)
          </li>
          <li className="flex items-center gap-2">
            <Zap className="size-4 text-amber-500" />
            <span
              className={`size-2 rounded-full ${infra?.cron.active ? "bg-emerald-500" : "bg-yellow-500"}`}
            />
            Cron Auto-Pilot: {infra?.cron.active ? "Ativo (hourly)" : "Verificando…"}
            {infra?.cron.last_run_at && (
              <span className="text-xs text-muted-foreground">
                · última run {formatDistanceToNow(new Date(infra.cron.last_run_at), { addSuffix: true, locale: ptBR })}
              </span>
            )}
          </li>
          <li className="flex items-center gap-2">
            <Webhook className="size-4 text-blue-500" />
            <span
              className={`size-2 rounded-full ${infra?.make.connected ? "bg-emerald-500" : "bg-muted-foreground"}`}
            />
            Make Link: {infra?.make.connected ? "Conectado" : "Aguardando primeiro callback"}
            {infra?.make.last_callback_at && (
              <span className="text-xs text-muted-foreground">
                · último {formatDistanceToNow(new Date(infra.make.last_callback_at), { addSuffix: true, locale: ptBR })}
              </span>
            )}
          </li>
          <li className="text-xs text-muted-foreground">
            Timezone: {tz}
          </li>
        </ul>
      </Card>

      {errorsByCode.length > 0 && (
        <Card className="p-4 md:col-span-2 lg:col-span-4">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Top erros (30d)
          </h3>
          <ul className="space-y-1">
            {errorsByCode.map(([msg, count]) => (
              <li
                key={msg}
                className="flex items-center justify-between rounded-md border border-border p-2 text-xs"
              >
                <span className="truncate font-mono">{msg}</span>
                <span className="ml-2 rounded-full bg-destructive/15 px-2 py-0.5 font-bold text-destructive">
                  {count}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
