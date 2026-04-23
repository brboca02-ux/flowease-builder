/**
 * make-heartbeat — ping silencioso (1×/dia) em todos os webhooks salvos.
 * Atualiza last_heartbeat_at e last_heartbeat_status para o LED de saúde.
 *
 * Disparado por pg_cron. Endpoint público, sem auth.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { assertInternalSecret } from "@/lib/internal-hook-auth.server";

type AdminClient = SupabaseClient<Database>;

const PING_TIMEOUT_MS = 8_000;

async function pingWebhook(url: string): Promise<{ ok: boolean; status: number }> {
  const body = JSON.stringify({
    type: "heartbeat",
    sent_at: new Date().toISOString(),
    note: "Lovable Publisher heartbeat — apenas verificação de saúde, ignore.",
  });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), PING_TIMEOUT_MS);
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Lovable-Heartbeat/1.0",
        "X-Heartbeat": "1",
      },
      body,
      signal: ctrl.signal,
    });
    clearTimeout(t);
    // Make.com aceita qualquer 2xx. 410/404 = morto.
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false, status: 0 };
  }
}

export const Route = createFileRoute("/api/public/hooks/make-heartbeat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = await assertInternalSecret(request);
        if (!auth.ok) return auth.response;

        const SUPABASE_URL = process.env.SUPABASE_URL;
        const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!SUPABASE_URL || !SERVICE_KEY) {
          return new Response(
            JSON.stringify({ ok: false, error: "missing env" }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        const admin: AdminClient = createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        const { data, error } = await admin
          .from("user_credentials")
          .select("id, encrypted_secret, label")
          .eq("provider", "webhook")
          .in("label", ["make_primary", "make_backup"]);

        if (error) {
          return new Response(
            JSON.stringify({ ok: false, error: error.message }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        const rows = (data ?? []) as Array<{ id: string; encrypted_secret: string; label: string }>;
        const results = await Promise.all(
          rows.map(async (r) => {
            if (!r.encrypted_secret?.startsWith("https://")) {
              return { id: r.id, ok: false, status: 0 };
            }
            const r2 = await pingWebhook(r.encrypted_secret);
            await admin
              .from("user_credentials")
              .update({
                last_heartbeat_at: new Date().toISOString(),
                last_heartbeat_status: r2.ok ? "ok" : "failed",
                // Se 410/404, marca inválido pra próximo publish usar backup
                is_valid: r2.status === 410 || r2.status === 404 ? false : undefined,
              })
              .eq("id", r.id);
            return { id: r.id, label: r.label, ok: r2.ok, status: r2.status };
          }),
        );

        return new Response(
          JSON.stringify({
            ok: true,
            checked: results.length,
            healthy: results.filter((x) => x.ok).length,
            results,
          }),
          { headers: { "Content-Type": "application/json" } },
        );
      },
    },
  },
});
