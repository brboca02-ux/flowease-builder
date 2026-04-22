import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useState, useMemo } from "react";
import {
  Webhook,
  Bot,
  Send,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

export const Route = createFileRoute("/agenda/debug")({
  head: () => ({ meta: [{ title: "Debug — Agenda Instagram" }] }),
  component: DebugPage,
});

interface RunRow {
  id: string;
  created_at: string;
  status: string;
  triggered_by: string;
  posts_generated: number;
  duration_ms: number | null;
  error_message: string | null;
  metadata: Record<string, unknown>;
}

interface EventRow {
  id: string;
  created_at: string;
  event_type: string;
  post_id: string;
  payload: Record<string, unknown>;
}

function useAutopilotRuns() {
  return useQuery({
    queryKey: ["autopilot_runs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("autopilot_runs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as RunRow[];
    },
    refetchInterval: 30_000,
  });
}

function usePostEvents() {
  return useQuery({
    queryKey: ["post_events"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("post_events")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data as EventRow[];
    },
    refetchInterval: 30_000,
  });
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { className: string; icon: React.ReactNode }> = {
    completed: {
      className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
      icon: <CheckCircle2 className="size-3" />,
    },
    posted: {
      className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
      icon: <CheckCircle2 className="size-3" />,
    },
    error: {
      className: "bg-destructive/15 text-destructive",
      icon: <XCircle className="size-3" />,
    },
    running: {
      className: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
      icon: <RefreshCw className="size-3 animate-spin" />,
    },
  };
  const cfg = map[status] ?? {
    className: "bg-muted text-muted-foreground",
    icon: <Clock className="size-3" />,
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cfg.className}`}
    >
      {cfg.icon}
      {status}
    </span>
  );
}

function DebugPage() {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [eventFilter, setEventFilter] = useState<string>("all");
  const { data: runs = [], isLoading: runsLoading, refetch: refetchRuns } = useAutopilotRuns();
  const { data: events = [], isLoading: eventsLoading, refetch: refetchEvents } = usePostEvents();

  const filteredRuns = useMemo(
    () => (statusFilter === "all" ? runs : runs.filter((r) => r.status === statusFilter)),
    [runs, statusFilter],
  );
  const filteredEvents = useMemo(
    () => (eventFilter === "all" ? events : events.filter((e) => e.event_type === eventFilter)),
    [events, eventFilter],
  );

  // Resumo do fluxo
  const lastRun = runs[0];
  const lastCallback = events.find(
    (e) => (e.payload as { source?: string })?.source === "make_callback",
  );
  const totalRuns24h = runs.filter(
    (r) => Date.now() - new Date(r.created_at).getTime() < 24 * 60 * 60 * 1000,
  ).length;
  const totalCallbacks24h = events.filter(
    (e) =>
      (e.payload as { source?: string })?.source === "make_callback" &&
      Date.now() - new Date(e.created_at).getTime() < 24 * 60 * 60 * 1000,
  ).length;

  return (
    <div className="h-full overflow-auto p-4">
      {/* Resumo do fluxo */}
      <Card className="mb-4 p-4">
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          Resumo do fluxo (24h)
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 rounded-lg border border-border p-3">
            <div className="grid size-10 place-items-center rounded-full bg-blue-500/15">
              <Clock className="size-5 text-blue-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Trigger (cron/manual)</div>
              <div className="text-lg font-bold">{totalRuns24h}</div>
              {lastRun && (
                <div className="text-[10px] text-muted-foreground">
                  último{" "}
                  {formatDistanceToNow(new Date(lastRun.created_at), {
                    addSuffix: true,
                    locale: ptBR,
                  })}
                </div>
              )}
            </div>
          </div>

          <ArrowRight className="size-5 text-muted-foreground" />

          <div className="flex items-center gap-2 rounded-lg border border-border p-3">
            <div className="grid size-10 place-items-center rounded-full bg-purple-500/15">
              <Bot className="size-5 text-purple-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Posts gerados</div>
              <div className="text-lg font-bold">
                {runs
                  .filter(
                    (r) => Date.now() - new Date(r.created_at).getTime() < 24 * 60 * 60 * 1000,
                  )
                  .reduce((sum, r) => sum + (r.posts_generated ?? 0), 0)}
              </div>
            </div>
          </div>

          <ArrowRight className="size-5 text-muted-foreground" />

          <div className="flex items-center gap-2 rounded-lg border border-border p-3">
            <div className="grid size-10 place-items-center rounded-full bg-amber-500/15">
              <Send className="size-5 text-amber-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Make.com (envio)</div>
              <div className="text-lg font-bold">
                {events.filter(
                  (e) =>
                    e.event_type === "scheduled" &&
                    Date.now() - new Date(e.created_at).getTime() < 24 * 60 * 60 * 1000,
                ).length}
              </div>
            </div>
          </div>

          <ArrowRight className="size-5 text-muted-foreground" />

          <div className="flex items-center gap-2 rounded-lg border border-border p-3">
            <div className="grid size-10 place-items-center rounded-full bg-emerald-500/15">
              <Webhook className="size-5 text-emerald-600" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Callbacks recebidos</div>
              <div className="text-lg font-bold">{totalCallbacks24h}</div>
              {lastCallback && (
                <div className="text-[10px] text-muted-foreground">
                  último{" "}
                  {formatDistanceToNow(new Date(lastCallback.created_at), {
                    addSuffix: true,
                    locale: ptBR,
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Autopilot Runs */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Auto-Pilot Runs ({filteredRuns.length})
            </h3>
            <div className="flex items-center gap-2">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="h-8 w-32 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="running">Running</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="error">Error</SelectItem>
                </SelectContent>
              </Select>
              <Button size="sm" variant="ghost" onClick={() => void refetchRuns()}>
                <RefreshCw className="size-3" />
              </Button>
            </div>
          </div>
          <div className="max-h-[500px] space-y-2 overflow-auto">
            {runsLoading && (
              <div className="text-center text-sm text-muted-foreground">Carregando…</div>
            )}
            {!runsLoading && filteredRuns.length === 0 && (
              <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                Nenhum run encontrado.
              </div>
            )}
            {filteredRuns.map((r) => (
              <div
                key={r.id}
                className="rounded-md border border-border p-2 text-xs hover:bg-muted/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={r.status} />
                    <Badge variant="outline" className="text-[10px]">
                      {r.triggered_by}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground">
                    {formatDistanceToNow(new Date(r.created_at), {
                      addSuffix: true,
                      locale: ptBR,
                    })}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-3 text-muted-foreground">
                  <span>{r.posts_generated} posts</span>
                  {r.duration_ms != null && <span>{r.duration_ms}ms</span>}
                </div>
                {r.error_message && (
                  <div className="mt-1 truncate rounded bg-destructive/10 px-1.5 py-0.5 font-mono text-[10px] text-destructive">
                    {r.error_message}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        {/* Post Events */}
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Post Events ({filteredEvents.length})
            </h3>
            <div className="flex items-center gap-2">
              <Select value={eventFilter} onValueChange={setEventFilter}>
                <SelectTrigger className="h-8 w-32 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="posted">Posted</SelectItem>
                  <SelectItem value="error">Error</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                </SelectContent>
              </Select>
              <Button size="sm" variant="ghost" onClick={() => void refetchEvents()}>
                <RefreshCw className="size-3" />
              </Button>
            </div>
          </div>
          <div className="max-h-[500px] space-y-2 overflow-auto">
            {eventsLoading && (
              <div className="text-center text-sm text-muted-foreground">Carregando…</div>
            )}
            {!eventsLoading && filteredEvents.length === 0 && (
              <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                Nenhum evento encontrado.
              </div>
            )}
            {filteredEvents.map((e) => {
              const source = (e.payload as { source?: string })?.source;
              return (
                <div
                  key={e.id}
                  className="rounded-md border border-border p-2 text-xs hover:bg-muted/30"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={e.event_type} />
                      {source && (
                        <Badge variant="outline" className="text-[10px]">
                          {source}
                        </Badge>
                      )}
                    </div>
                    <span className="text-muted-foreground">
                      {formatDistanceToNow(new Date(e.created_at), {
                        addSuffix: true,
                        locale: ptBR,
                      })}
                    </span>
                  </div>
                  <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground">
                    post: {e.post_id.slice(0, 8)}…
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
