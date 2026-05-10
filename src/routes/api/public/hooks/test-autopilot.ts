// Endpoint de teste manual do auto-pilot.
// Dispara o tick e retorna sumário síncrono. Aguardar o callback do Make
// é responsabilidade do cliente (polling em /infra-status após).
// Auth: requer user autenticado (Authorization: Bearer <user JWT>).

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { withInternalSecretHeaders } from "@/lib/internal-hook-auth.server";
import type { AutopilotRunStatus } from "@/lib/autopilot-status";

interface TickResponse {
  ok: boolean;
  triggered?: number;
  skipped?: number;
  details?: { triggered: string[]; skipped: Array<{ user_id: string; reason: string }> };
  error?: string;
}

export const Route = createFileRoute("/api/public/hooks/test-autopilot")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const SUPABASE_URL = process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL;
        const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const ANON_KEY =
          process.env.SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

        if (!SUPABASE_URL || !SERVICE_KEY || !ANON_KEY) {
          return new Response(JSON.stringify({ error: "Server misconfigured" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        // Verifica auth do usuário
        const authHeader = request.headers.get("authorization");
        const token = authHeader?.replace("Bearer ", "");
        if (!token) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        const userClient = createClient(SUPABASE_URL, ANON_KEY, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false },
        });
        const { data: userData, error: userErr } = await userClient.auth.getUser();
        if (userErr || !userData.user) {
          return new Response(JSON.stringify({ error: "Invalid token" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }
        const userId = userData.user.id;

        const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        const startedAt = Date.now();

        // Registra run de teste manual
        const runQuery = admin
          .from("autopilot_runs")
          .insert({
            user_id: userId,
            status: "running" satisfies AutopilotRunStatus,
            triggered_by: "manual",
            metadata: { source: "test_button" },
          })
          .select("id")
          .maybeSingle();

        const runRow = await runQuery.then(({ data, error }) => {
          if (error) {
            console.error("[test-autopilot] Erro ao criar run:", error);
            return null;
          }
          return data;
        });

        // Dispara o tick (mesmo endpoint que o cron chama)
        let tickResult: TickResponse | null = null;
        let tickError: string | null = null;
        try {
          // Usa URL absoluta da própria origem
          const url = new URL(request.url);
          const tickUrl = `${url.origin}/api/public/hooks/auto-pilot-tick`;
          const res = await fetch(tickUrl, {
            method: "POST",
            headers: withInternalSecretHeaders(),
            body: JSON.stringify({}),
          });
          tickResult = (await res.json()) as TickResponse;
          if (!res.ok) tickError = tickResult.error ?? `HTTP ${res.status}`;
        } catch (err) {
          tickError = (err as Error).message;
        }

        const durationMs = Date.now() - startedAt;
        const finalStatus: AutopilotRunStatus = tickError ? "failed" : "success";

        if (runRow) {
          await admin
            .from("autopilot_runs")
            .update({
              status: finalStatus,
              completed_at: new Date().toISOString(),
              duration_ms: durationMs,
              error_message: tickError,
              posts_generated: tickResult?.triggered ?? 0,
              metadata: {
                source: "test_button",
                tick_response: tickResult,
              },
            })
            .eq("id", runRow.id);
        }

        return new Response(
          JSON.stringify({
            ok: !tickError,
            run_id: runRow?.id ?? null,
            duration_ms: durationMs,
            tick: tickResult,
            error: tickError,
            note: "Aguarde até 2 minutos pelo callback do Make.com em /agenda/health",
          }),
          {
            status: tickError ? 500 : 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      },
    },
  },
});
