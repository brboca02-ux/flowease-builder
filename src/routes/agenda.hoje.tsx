import { createFileRoute, Link } from "@tanstack/react-router";
import {
  useTodayPosts,
  useUpcomingQueue,
  useErrorPosts,
  useProfile,
  useRealtimePosts,
} from "@/lib/agenda-api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Shimmer } from "@/components/ui/shimmer";
import { AlertTriangle, CheckCircle2, Clock, Sparkles } from "lucide-react";
import { NextPostCountdown } from "@/components/agenda/NextPostCountdown";
import { ProactiveAlerts } from "@/components/agenda/ProactiveAlerts";
import { ResolveErrorWizard } from "@/components/agenda/ResolveErrorWizard";
import { PostStatusBadge } from "@/components/agenda/PostStatusBadge";
import { formatScheduledLocal } from "@/lib/timezone";
import { useState } from "react";
import type { Post } from "@/lib/agenda-api";

export const Route = createFileRoute("/agenda/hoje")({
  head: () => ({
    meta: [
      { title: "Hoje — Agenda Instagram" },
      { name: "description", content: "Painel operacional do dia: fila, alertas e métricas." },
    ],
  }),
  component: AgendaHoje,
});

function AgendaHoje() {
  useRealtimePosts();
  const { data: profile } = useProfile();
  const tz = profile?.timezone ?? "America/Sao_Paulo";
  const { data: today = [], isLoading: loadingToday } = useTodayPosts(tz);
  const { data: queue = [], isLoading: loadingQueue } = useUpcomingQueue(10);
  const { data: errors = [] } = useErrorPosts();
  const [resolving, setResolving] = useState<Post | null>(null);

  const posted = today.filter((p) => p.status === "posted").length;
  const scheduled = today.filter((p) =>
    ["scheduled", "publishing", "sent_to_buffer", "awaiting_confirmation"].includes(p.status),
  ).length;
  const todayErrors = today.filter((p) => p.status === "error" || p.status === "unknown").length;

  return (
    <div className="flex h-full flex-col overflow-auto p-4">
      <ProactiveAlerts />

      {/* Stats */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        <StatCard
          icon={CheckCircle2}
          label="Publicados hoje"
          value={posted}
          color="text-emerald-600"
          loading={loadingToday}
        />
        <StatCard
          icon={Clock}
          label="Agendados hoje"
          value={scheduled}
          color="text-blue-600"
          loading={loadingToday}
        />
        <StatCard
          icon={AlertTriangle}
          label="Erros hoje"
          value={todayErrors}
          color={todayErrors > 0 ? "text-destructive" : "text-muted-foreground"}
          loading={loadingToday}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Next post */}
        <Card className="p-4 lg:col-span-1">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Próxima publicação
          </h3>
          <NextPostCountdown queue={queue} tz={tz} />
        </Card>

        {/* Queue */}
        <Card className="p-4 lg:col-span-2">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
            Fila — próximos {queue.length}
          </h3>
          {loadingQueue ? (
            <ul className="space-y-2" aria-busy="true">
              {Array.from({ length: 4 }).map((_, i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 rounded-md border border-border p-2"
                >
                  <Shimmer className="size-12 shrink-0 rounded" />
                  <div className="flex-1 space-y-2">
                    <Shimmer className="h-4 w-2/3" />
                    <Shimmer className="h-3 w-1/3" />
                  </div>
                  <Shimmer className="h-5 w-16 rounded-full" />
                </li>
              ))}
            </ul>
          ) : queue.length === 0 ? (
            <div className="grid place-items-center py-8 text-sm text-muted-foreground">
              <div className="text-center">
                <Sparkles className="mx-auto mb-2 size-6 opacity-50" />
                Nenhum post agendado.{" "}
                <Link to="/agenda" className="text-primary hover:underline">
                  Criar agora →
                </Link>
              </div>
            </div>
          ) : (
            <ul className="space-y-2">
              {queue.map((p) => {
                const fmt = formatScheduledLocal(p.scheduled_at, tz);
                return (
                  <li
                    key={p.id}
                    className="flex items-center gap-3 rounded-md border border-border p-2"
                  >
                    {p.media_url ? (
                      <div className="size-12 shrink-0 overflow-hidden rounded bg-muted">
                        <ThumbImg url={p.media_url} />
                      </div>
                    ) : (
                      <div className="grid size-12 shrink-0 place-items-center rounded bg-muted text-xs text-muted-foreground">
                        sem mídia
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">
                        {p.title || (p.caption.slice(0, 60) || "(sem título)")}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {fmt?.full} · <span className="opacity-70">{fmt?.tzLabel}</span>
                      </div>
                    </div>
                    <PostStatusBadge status={p.status} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Errors */}
      {errors.length > 0 && (
        <Card className="mt-4 border-destructive/40 p-4">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-destructive">
            <AlertTriangle className="size-4" /> Posts com erro
          </h3>
          <ul className="space-y-2">
            {errors.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-md border border-destructive/30 bg-destructive/5 p-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">
                    {p.title || p.caption.slice(0, 60) || "(sem título)"}
                  </div>
                  <div className="truncate text-xs text-destructive">{p.error_message}</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => setResolving(p)}>
                  Resolver
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ResolveErrorWizard post={resolving} onClose={() => setResolving(null)} />
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
  loading = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  color: string;
  loading?: boolean;
}) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-3">
        <Icon className={`size-8 ${color}`} />
        <div>
          {loading ? (
            <Shimmer className="h-7 w-10" />
          ) : (
            <div className="text-2xl font-bold">{value}</div>
          )}
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      </div>
    </Card>
  );
}

import { useEffect, useState as useState2 } from "react";
import { supabase } from "@/integrations/supabase/client";

function ThumbImg({ url }: { url: string }) {
  const [signed, setSigned] = useState2<string | null>(null);
  useEffect(() => {
    let active = true;
    void (async () => {
      const path = extractStoragePath(url);
      if (!path) {
        if (active) setSigned(url);
        return;
      }
      const { data } = await supabase.storage.from("post-media").createSignedUrl(path, 3600);
      if (active) setSigned(data?.signedUrl ?? null);
    })();
    return () => {
      active = false;
    };
  }, [url]);
  if (!signed) return <div className="size-full bg-muted" />;
  return <img src={signed} alt="" className="size-full object-cover" />;
}

function extractStoragePath(url: string): string | null {
  const m = url.match(/post-media\/(.+)$/);
  return m ? m[1] : null;
}
