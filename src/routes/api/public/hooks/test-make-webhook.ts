// Endpoint que dispara um payload de teste ao webhook do Make.com.
// Calcula o HMAC SHA-256 server-side com MAKE_WEBHOOK_SECRET e nunca expõe o
// segredo ao cliente. Requer auth do usuário.

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createHmac } from "crypto";
import { z } from "zod";

const Schema = z.object({
  webhook_url: z
    .string()
    .url()
    .max(500)
    .refine((u) => u.startsWith("https://"), "URL deve ser HTTPS"),
});

export const Route = createFileRoute("/api/public/hooks/test-make-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const SUPABASE_URL = process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL;
        const ANON_KEY =
          process.env.SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
        const MAKE_SECRET = process.env.MAKE_WEBHOOK_SECRET;

        if (!SUPABASE_URL || !ANON_KEY || !MAKE_SECRET) {
          return new Response(JSON.stringify({ error: "Server misconfigured" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        // Auth do usuário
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

        // Valida body
        let body: z.infer<typeof Schema>;
        try {
          body = Schema.parse(await request.json());
        } catch (err) {
          return new Response(
            JSON.stringify({ error: "Invalid payload", details: (err as Error).message }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }

        // Payload de teste — espelha o que o auto-pilot manda em produção
        const samplePayload = {
          post_id: "00000000-0000-0000-0000-000000000000",
          user_id: userData.user.id,
          caption:
            "Teste de integração Lovable → Make.com 🚀\nSe você está vendo isso no Make, a conexão funciona!",
          media_url: "https://flow-bloom-automations.lovable.app/og-test-1080.png",
          media_type: "image",
          hashtags: ["#teste", "#integracao", "#lovable"],
          scheduled_at: new Date().toISOString(),
          test_mode: true,
        };

        const rawBody = JSON.stringify(samplePayload);
        const signature = createHmac("sha256", MAKE_SECRET).update(rawBody).digest("hex");

        const startedAt = Date.now();
        let statusCode = 0;
        let responsePreview = "";
        let errorMessage: string | null = null;

        try {
          const ctrl = new AbortController();
          const timeout = setTimeout(() => ctrl.abort(), 15_000);
          const res = await fetch(body.webhook_url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-make-signature": signature,
              "user-agent": "Lovable-Make-Test/1.0",
            },
            body: rawBody,
            signal: ctrl.signal,
          });
          clearTimeout(timeout);
          statusCode = res.status;
          const text = await res.text();
          responsePreview = text.slice(0, 500);
        } catch (err) {
          errorMessage = (err as Error).message ?? "Network error";
        }

        const latencyMs = Date.now() - startedAt;
        const ok = !errorMessage && statusCode >= 200 && statusCode < 300;

        // Se o Make.com aceitou o payload, marca o perfil como conectado.
        // O teste é prova suficiente de que a integração está viva.
        if (ok) {
          try {
            await userClient
              .from("profiles")
              .update({ buffer_connected: true, updated_at: new Date().toISOString() })
              .eq("user_id", userData.user.id);
          } catch {
            // Não falha o teste se o update der erro — só loga via response.
          }
        }

        return new Response(
          JSON.stringify({
            ok,
            status_code: statusCode,
            latency_ms: latencyMs,
            response_preview: responsePreview,
            error: errorMessage,
            sent_payload: samplePayload,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        );
      },
    },
  },
});
