// Endpoint público (read-only) que retorna o status da infraestrutura de
// automação: presença do cron job pg_cron, última execução do auto-pilot,
// e timestamp do último callback recebido do Make.com.
// Não expõe dados sensíveis nem PII — apenas flags + timestamps.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

interface AutopilotRunRow {
  created_at: string;
  status: string;
  triggered_by: string;
}

interface PostEventRow {
  created_at: string;
  payload: Record<string, unknown>;
}

export const Route = createFileRoute("/api/public/hooks/infra-status")({
  server: {
    handlers: {
      GET: async () => {
        const SUPABASE_URL = process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL;
        const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

        if (!SUPABASE_URL || !SERVICE_KEY) {
          return new Response(JSON.stringify({ error: "Server misconfigured" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        // Cron job — read via SQL RPC since cron schema isn't exposed via PostgREST.
        // Fallback gracioso se a função não existir.
        let cronActive = false;
        let cronSchedule: string | null = null;
        let cronJobName: string | null = null;
        try {
          const { data: cronRows } = await admin.rpc("get_autopilot_cron_status");
          const row = (cronRows as Array<{ jobname: string; schedule: string; active: boolean }> | null)?.[0];
          if (row) {
            cronActive = row.active;
            cronSchedule = row.schedule;
            cronJobName = row.jobname;
          }
        } catch {
          // ignore — fallback abaixo
        }

        // Última run do auto-pilot
        const { data: lastRun } = await admin
          .from("autopilot_runs")
          .select("created_at, status, triggered_by")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle<AutopilotRunRow>();

        // Fallback: se cron não pôde ser lido, considera ativo se houve run cron < 2h
        if (!cronActive && lastRun?.triggered_by === "cron") {
          const ageMs = Date.now() - new Date(lastRun.created_at).getTime();
          if (ageMs < 2 * 60 * 60 * 1000) {
            cronActive = true;
            cronSchedule = "0 * * * *";
            cronJobName = "auto-pilot-tick-hourly";
          }
        }

        // Último callback do Make
        const { data: lastMakeEvents } = await admin
          .from("post_events")
          .select("created_at, payload")
          .in("event_type", ["posted", "error"])
          .order("created_at", { ascending: false })
          .limit(20);

        const makeEvent = (lastMakeEvents ?? []).find((e: PostEventRow) => {
          const src = (e.payload as { source?: string })?.source;
          return src === "make_callback";
        });

        const makePayload = (makeEvent?.payload ?? {}) as {
          status?: string;
          source?: string;
          error?: string;
        };
        const rawStatus = (makePayload.status ?? "").toLowerCase();
        const makeLastStatus: "success" | "error" | "unknown" | null = makeEvent
          ? rawStatus === "posted" || rawStatus === "success" || rawStatus === "ok"
            ? "success"
            : rawStatus === "error" || rawStatus === "failed"
              ? "error"
              : "unknown"
          : null;

        // Idade do último callback (em horas, fracionário)
        const callbackAgeHours = makeEvent
          ? (Date.now() - new Date(makeEvent.created_at).getTime()) / (1000 * 60 * 60)
          : null;

        // Cérebro de captura: última tendência recebida + contagem 24h.
        const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { data: lastTrend } = await admin
          .from("trend_items")
          .select("created_at")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle<{ created_at: string }>();
        const { count: trendCount } = await admin
          .from("trend_items")
          .select("id", { count: "exact", head: true })
          .gte("created_at", since24h);
        const captureConnected = Boolean(
          lastTrend &&
            Date.now() - new Date(lastTrend.created_at).getTime() < 24 * 60 * 60 * 1000,
        );

        return new Response(
          JSON.stringify({
            ok: true,
            cron: {
              active: cronActive,
              schedule: cronSchedule,
              job_name: cronJobName,
              last_run_at: lastRun?.created_at ?? null,
              last_run_status: lastRun?.status ?? null,
            },
            make: {
              connected: Boolean(makeEvent),
              last_callback_at: makeEvent?.created_at ?? null,
              last_callback_age_hours: callbackAgeHours,
              last_status: makeLastStatus,
              last_error: makePayload.error ?? null,
            },
            capture: {
              connected: captureConnected,
              last_received_at: lastTrend?.created_at ?? null,
              items_24h: trendCount ?? 0,
            },
            checked_at: new Date().toISOString(),
          }),
          {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": "public, max-age=30",
            },
          },
        );
      },
    },
  },
});
