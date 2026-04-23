/**
 * resume-stuck-jobs — Watchdog do pipeline Acelera IA.
 *
 * Acionado pelo pg_cron a cada 2 minutos. Detecta:
 *   1. Jobs em "processing" cujo last_heartbeat_at ficou parado > 90s
 *      → marca itens "processing" → "queued" (re-enfileira)
 *      → atualiza heartbeat para retomar contagem
 *   2. Jobs em "processing" sem heartbeat por > 10min
 *      → marca como "failed" com error_code = "stale_heartbeat"
 *
 * Endpoint público (/api/public/*) — protegido por X-Internal-Secret.
 */
import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertInternalSecret } from "@/lib/internal-hook-auth.server";

const STUCK_HEARTBEAT_MS = 90 * 1000;
const DEAD_HEARTBEAT_MS = 10 * 60 * 1000;

export const Route = createFileRoute("/api/public/hooks/resume-stuck-jobs")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await assertInternalSecret(request);
        if (!auth.ok) return auth.response;

        const now = Date.now();
        const stuckCutoff = new Date(now - STUCK_HEARTBEAT_MS).toISOString();
        const deadCutoff = new Date(now - DEAD_HEARTBEAT_MS).toISOString();

        // 1. Jobs mortos → failed
        const { data: deadJobs, error: deadErr } = await supabaseAdmin
          .from("creative_jobs")
          .select("id, user_id")
          .eq("status", "processing")
          .lt("last_heartbeat_at", deadCutoff);

        if (deadErr) {
          console.error("[resume-stuck-jobs] dead query failed:", deadErr.message);
        }

        let killed = 0;
        for (const job of deadJobs ?? []) {
          const { error: updErr } = await supabaseAdmin
            .from("creative_jobs")
            .update({
              status: "failed",
              error_code: "stale_heartbeat",
              error_message: "Job sem heartbeat por mais de 10 minutos.",
              finished_at: new Date().toISOString(),
            })
            .eq("id", job.id)
            .eq("status", "processing");
          if (!updErr) {
            killed++;
            await supabaseAdmin.from("creative_job_logs").insert({
              job_id: job.id,
              user_id: job.user_id,
              event: "watchdog_killed",
              payload: { reason: "stale_heartbeat", cutoff_ms: DEAD_HEARTBEAT_MS },
            });
          }
        }

        // 2. Jobs travados (mas ainda recuperáveis) → re-enqueue items
        const { data: stuckJobs, error: stuckErr } = await supabaseAdmin
          .from("creative_jobs")
          .select("id, user_id")
          .eq("status", "processing")
          .lt("last_heartbeat_at", stuckCutoff)
          .gte("last_heartbeat_at", deadCutoff);

        if (stuckErr) {
          console.error("[resume-stuck-jobs] stuck query failed:", stuckErr.message);
        }

        let resumed = 0;
        for (const job of stuckJobs ?? []) {
          // Re-enfileira items "processing" do job
          const { error: itemErr, count } = await supabaseAdmin
            .from("creative_job_items")
            .update({ status: "queued" }, { count: "exact" })
            .eq("job_id", job.id)
            .eq("status", "processing");

          if (itemErr) {
            console.error(
              "[resume-stuck-jobs] requeue items failed:",
              job.id,
              itemErr.message,
            );
            continue;
          }

          // Atualiza heartbeat para evitar loop
          await supabaseAdmin
            .from("creative_jobs")
            .update({ last_heartbeat_at: new Date().toISOString() })
            .eq("id", job.id);

          resumed++;
          await supabaseAdmin.from("creative_job_logs").insert({
            job_id: job.id,
            user_id: job.user_id,
            event: "watchdog_resumed",
            payload: { requeued_items: count ?? 0 },
          });
        }

        return new Response(
          JSON.stringify({
            ok: true,
            killed,
            resumed,
            considered_dead: deadJobs?.length ?? 0,
            considered_stuck: stuckJobs?.length ?? 0,
            checked_at: new Date().toISOString(),
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
