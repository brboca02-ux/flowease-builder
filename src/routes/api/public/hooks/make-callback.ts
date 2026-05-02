// Webhook callback do Make.com após publicar no Instagram.
// Payload esperado: { post_id, status: 'posted'|'error', instagram_url?, error? }
// Verifica HMAC SHA-256 do body com MAKE_WEBHOOK_SECRET.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";

const CallbackSchema = z.object({
  post_id: z.string().uuid(),
  status: z.enum(["posted", "error"]),
  instagram_url: z.string().url().max(2000).optional(),
  error: z.string().max(2000).optional(),
});

function verifySig(secret: string, body: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  const sigBuf = Buffer.from(signature, "hex");
  const expBuf = Buffer.from(expected, "hex");
  if (sigBuf.length !== expBuf.length) return false;
  try {
    return timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

export const Route = createFileRoute("/api/public/hooks/make-callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const SUPABASE_URL = process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL;
        const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const MAKE_SECRET = process.env.MAKE_WEBHOOK_SECRET;

        if (!SUPABASE_URL || !SERVICE_KEY || !MAKE_SECRET) {
          return new Response(
            JSON.stringify({ error: "Server misconfigured" }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        const rawBody = await request.text();
        const sig = request.headers.get("x-make-signature");

        if (!verifySig(MAKE_SECRET, rawBody, sig)) {
          return new Response(
            JSON.stringify({ error: "Invalid signature" }),
            { status: 401, headers: { "Content-Type": "application/json" } },
          );
        }

        let parsed: z.infer<typeof CallbackSchema>;
        try {
          parsed = CallbackSchema.parse(JSON.parse(rawBody));
        } catch (err) {
          return new Response(
            JSON.stringify({ error: "Invalid payload", details: (err as Error).message }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }

        const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        // Lê post p/ obter user_id (necessário p/ post_events)
        const { data: posts, error: pErr } = await admin
          .from("instagram_posts")
          .select("user_id, status")
          .eq("id", parsed.post_id);

        if (pErr) {
          console.error("[make-callback] Erro ao buscar post:", pErr);
          return new Response(
            JSON.stringify({ error: "Database error" }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        if (!posts || posts.length === 0) {
          return new Response(
            JSON.stringify({ error: "Post not found" }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          );
        }

        if (posts.length > 1) {
          console.error(`[make-callback] Múltiplos posts encontrados para ID: ${parsed.post_id}`);
          // Continuamos com o primeiro por segurança, mas logamos o erro de integridade
        }

        const post = posts[0];

        if (!post) {
          return new Response(
            JSON.stringify({ error: "Post not found" }),
            { status: 404, headers: { "Content-Type": "application/json" } },
          );
        }

        const now = new Date().toISOString();

        if (parsed.status === "posted") {
          await admin
            .from("instagram_posts")
            .update({
              status: "posted",
              posted_at: now,
              published_confirmed_at: now,
              external_post_url: parsed.instagram_url ?? null,
              error_message: null,
            })
            .eq("id", parsed.post_id);

          await admin.from("post_events").insert({
            post_id: parsed.post_id,
            user_id: post.user_id,
            event_type: "posted",
            payload: { source: "make_callback", instagram_url: parsed.instagram_url ?? null },
          });
        } else {
          await admin
            .from("instagram_posts")
            .update({
              status: "error",
              error_message: parsed.error ?? "Erro reportado pelo Make.com",
            })
            .eq("id", parsed.post_id);

          await admin.from("post_events").insert({
            post_id: parsed.post_id,
            user_id: post.user_id,
            event_type: "error",
            payload: { source: "make_callback", error: parsed.error ?? null },
          });
        }

        return new Response(JSON.stringify({ ok: true }), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
