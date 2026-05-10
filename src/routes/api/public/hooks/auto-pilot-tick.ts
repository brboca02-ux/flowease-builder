// Cron tick: chamada hourly pelo pg_cron. Converte UTC -> timezone local do
// usuário (via Intl com fallback America/Sao_Paulo) e compara com
// generation_day + generation_hour da config. Dispara auto-pilot-generate
// com cooldown de 6h para evitar double-fire.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { assertInternalSecret } from "@/lib/internal-hook-auth.server";

interface AutoConfigRow {
  user_id: string;
  generation_day: number;
  generation_hour: number;
  last_generated_at: string | null;
}

interface ProfileRow {
  user_id: string;
  timezone: string;
}

// Converte agora() para o timezone informado e devolve dia da semana (0=dom)
// e hora (0-23). Usa Intl.DateTimeFormat — disponível no runtime Worker.
function getLocalDayHour(tz: string): { day: number; hour: number } {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
      hour: "numeric",
      hour12: false,
    });
    const parts = fmt.formatToParts(new Date());
    const weekday = parts.find((p) => p.type === "weekday")?.value ?? "Sun";
    const hourStr = parts.find((p) => p.type === "hour")?.value ?? "0";
    // Intl pode devolver "24" para meia-noite em alguns engines — normaliza
    const hour = parseInt(hourStr, 10) % 24;
    const dayMap: Record<string, number> = {
      Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
    };
    return { day: dayMap[weekday] ?? 0, hour };
  } catch {
    // Timezone inválido — fallback UTC (não trava o cron)
    const now = new Date();
    return { day: now.getUTCDay(), hour: now.getUTCHours() };
  }
}

export const Route = createFileRoute("/api/public/hooks/auto-pilot-tick")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await assertInternalSecret(request);
        if (!auth.ok) return auth.response;

        const SUPABASE_URL = process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL;
        const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!SUPABASE_URL || !SERVICE_KEY) {
          return new Response(JSON.stringify({ error: "missing env" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        const { data: configs, error: cfgErr } = await admin
          .from("auto_pilot_config")
          .select("user_id, generation_day, generation_hour, last_generated_at")
          .eq("enabled", true);

        if (cfgErr) {
          return new Response(JSON.stringify({ error: cfgErr.message }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        const userIds = (configs ?? []).map((c: AutoConfigRow) => c.user_id);
        if (userIds.length === 0) {
          return new Response(
            JSON.stringify({ ok: true, triggered: 0, message: "no enabled configs" }),
            { headers: { "Content-Type": "application/json" } },
          );
        }

        const { data: profiles } = await admin
          .from("profiles")
          .select("user_id, timezone")
          .in("user_id", userIds);

        const tzMap = new Map<string, string>(
          (profiles ?? []).map((p: ProfileRow) => [p.user_id, p.timezone || "America/Sao_Paulo"]),
        );

        const triggered: string[] = [];
        const skipped: Array<{ user_id: string; reason: string }> = [];

        for (const cfg of (configs ?? []) as AutoConfigRow[]) {
          const tz = tzMap.get(cfg.user_id) ?? "America/Sao_Paulo";
          const { day, hour } = getLocalDayHour(tz);

          if (day !== cfg.generation_day || hour !== cfg.generation_hour) {
            skipped.push({ user_id: cfg.user_id, reason: "not_scheduled_hour" });
            continue;
          }

          // Anti double-fire transacional: um ÚNICO UPDATE condicional
          // reserva o slot. Se outra instância do tick já reservou nas
          // últimas 6h, claim retorna false e pulamos.
          const { data: claimed, error: claimErr } = await admin.rpc(
            "autopilot_try_claim",
            { uid: cfg.user_id },
          );

          if (claimErr) {
            skipped.push({ user_id: cfg.user_id, reason: `claim_error: ${claimErr.message}` });
            continue;
          }
          if (!claimed) {
            skipped.push({ user_id: cfg.user_id, reason: "recently_generated" });
            continue;
          }

          // Dispara edge function (o claim já está reservado; se a edge
          // falhar, o run marcado como failed preserva o log. O cooldown
          // de 6h é um teto para não martelar em erro).
          try {
            const res = await fetch(`${SUPABASE_URL}/functions/v1/auto-pilot-generate`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${SERVICE_KEY}`,
              },
              body: JSON.stringify({
                user_id: cfg.user_id,
                triggered_by: "cron",
              }),
            });
            if (res.ok) {
              triggered.push(cfg.user_id);
            } else {
              skipped.push({ user_id: cfg.user_id, reason: `http_${res.status}` });
            }
          } catch (err) {
            skipped.push({
              user_id: cfg.user_id,
              reason: `error: ${(err as Error).message}`,
            });
          }
        }

        return new Response(
          JSON.stringify({
            ok: true,
            triggered: triggered.length,
            skipped: skipped.length,
            details: { triggered, skipped },
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
