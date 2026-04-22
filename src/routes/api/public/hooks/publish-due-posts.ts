/**
 * Publisher — "Vigia" que detecta posts vencidos e envia ao Make.com.
 *
 * Acionado por pg_cron a cada 1 minuto. Para cada post pronto:
 *   1. Reserva o post (status -> in_transit) atomicamente via claim_due_posts
 *   2. Valida a URL da mídia com HEAD request
 *   3. Resolve a URL do webhook (user_credentials > env MAKE_WEBHOOK_URL)
 *   4. Envia POST assinado (HMAC SHA-256) para o Make
 *   5. Sucesso → status sent_to_buffer (a confirmação final virá via make-callback)
 *   6. Falha → backoff exponencial (5min, 15min) ou error após 3 tentativas
 *
 * Endpoint público (/api/public/*) — não requer auth pois é chamado pelo pg_cron.
 * Toda a operação usa o admin client (service role).
 */

import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac } from "crypto";
import type { Database } from "@/integrations/supabase/types";

type AdminClient = SupabaseClient<Database>;

interface DuePost {
  id: string;
  user_id: string;
  title: string | null;
  caption: string;
  media_url: string | null;
  media_type: string | null;
  hashtags: string[];
  post_type: "feed" | "reels" | "story";
  scheduled_at: string;
  timezone: string;
  retry_count: number;
  source: string;
  content_category: string | null;
}

interface CredentialRow {
  encrypted_secret: string;
  is_valid: boolean;
}

const MAX_RETRIES = 3;
const RETRY_DELAYS_MIN = [5, 15]; // attempts 1->5min, 2->15min, 3->error
const FETCH_TIMEOUT_MS = 15_000;

function envOrThrow(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("WEBHOOK_TIMEOUT")), ms),
    ),
  ]);
}

/**
 * Resolve a media reference to a publicly accessible HTTPS URL.
 * Accepts:
 *   - Full HTTPS URLs (returned as-is)
 *   - Storage paths "bucket/path/to/file.png" → signed URL (7 days)
 */
async function resolveMediaUrl(
  admin: AdminClient,
  mediaRef: string,
): Promise<string | null> {
  if (mediaRef.startsWith("https://") || mediaRef.startsWith("http://")) {
    return mediaRef;
  }
  // Treat as storage path: first segment = bucket, rest = object path
  const slash = mediaRef.indexOf("/");
  if (slash <= 0) return null;
  const bucket = mediaRef.slice(0, slash);
  const objectPath = mediaRef.slice(slash + 1);

  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrl(objectPath, 60 * 60 * 24 * 7); // 7 days

  if (error || !data?.signedUrl) {
    console.error("[publisher] createSignedUrl failed:", error?.message, mediaRef);
    return null;
  }
  return data.signedUrl;
}

/**
 * Valida se a URL da mídia ainda está acessível.
 * Returns true if HEAD returns 2xx, false otherwise.
 */
async function validateMediaUrl(url: string): Promise<boolean> {
  try {
    const res = await withTimeout(
      fetch(url, { method: "HEAD", redirect: "follow" }),
      8_000,
    );
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Resolve webhook URL — primeiro tenta credenciais do usuário, depois fallback global.
 */
async function resolveWebhookUrl(
  admin: AdminClient,
  userId: string,
): Promise<string | null> {
  const { data } = await admin
    .from("user_credentials")
    .select("encrypted_secret, is_valid")
    .eq("user_id", userId)
    .eq("provider", "webhook")
    .eq("is_valid", true)
    .maybeSingle<CredentialRow>();

  if (data?.encrypted_secret && data.encrypted_secret.startsWith("https://")) {
    return data.encrypted_secret;
  }

  return process.env.MAKE_WEBHOOK_URL ?? null;
}

interface PublishResult {
  ok: boolean;
  status: number;
  errorCode?: string;
  errorMessage?: string;
}

async function sendToMake(
  webhookUrl: string,
  post: DuePost,
  origin: string,
): Promise<PublishResult> {
  const payload = {
    post_id: post.id,
    user_id: post.user_id,
    title: post.title,
    caption: post.caption,
    hashtags: post.hashtags,
    full_caption: `${post.caption}\n\n${post.hashtags.join(" ")}`.trim(),
    media_url: post.media_url,
    media_type: post.media_type,
    post_type: post.post_type,
    scheduled_at: post.scheduled_at,
    timezone: post.timezone,
    content_category: post.content_category,
    source: post.source,
    callback_url: `${origin}/api/public/hooks/make-callback`,
  };

  const body = JSON.stringify(payload);

  // Assinatura HMAC para o Make verificar autenticidade
  const secret = process.env.MAKE_WEBHOOK_SECRET;
  const signature = secret
    ? createHmac("sha256", secret).update(body).digest("hex")
    : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "Lovable-Publisher/1.0",
  };
  if (signature) headers["X-Webhook-Signature"] = signature;

  try {
    const res = await withTimeout(
      fetch(webhookUrl, { method: "POST", headers, body }),
      FETCH_TIMEOUT_MS,
    );

    if (res.ok) return { ok: true, status: res.status };

    if (res.status === 429) {
      return { ok: false, status: 429, errorCode: "WEBHOOK_429" };
    }
    if (res.status >= 500) {
      return { ok: false, status: res.status, errorCode: "WEBHOOK_5XX" };
    }
    return { ok: false, status: res.status, errorCode: "WEBHOOK_4XX" };
  } catch (err) {
    const msg = (err as Error).message;
    if (msg === "WEBHOOK_TIMEOUT") {
      return { ok: false, status: 0, errorCode: "WEBHOOK_TIMEOUT" };
    }
    return {
      ok: false,
      status: 0,
      errorCode: "WEBHOOK_TIMEOUT",
      errorMessage: msg,
    };
  }
}

async function processPost(
  admin: AdminClient,
  post: DuePost,
  origin: string,
): Promise<{ id: string; outcome: "sent" | "retry" | "error"; reason?: string }> {
  // 1. Resolver mídia (path do bucket → URL assinada) e validar
  let resolvedMediaUrl: string | null = null;
  if (post.media_url) {
    resolvedMediaUrl = await resolveMediaUrl(admin, post.media_url);
    if (!resolvedMediaUrl) {
      await admin
        .from("instagram_posts")
        .update({
          status: "error",
          error_message: "MEDIA_INVALID",
          updated_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      return { id: post.id, outcome: "error", reason: "MEDIA_INVALID" };
    }
    const ok = await validateMediaUrl(resolvedMediaUrl);
    if (!ok) {
      await admin
        .from("instagram_posts")
        .update({
          status: "error",
          error_message: "MEDIA_EXPIRED",
          updated_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      await admin.from("post_events").insert({
        post_id: post.id,
        user_id: post.user_id,
        event_type: "publish_attempt",
        payload: { ok: false, reason: "MEDIA_EXPIRED" },
      });
      return { id: post.id, outcome: "error", reason: "MEDIA_EXPIRED" };
    }
  }

  // 2. Resolver webhook
  const webhookUrl = await resolveWebhookUrl(admin, post.user_id);
  if (!webhookUrl) {
    await admin
      .from("instagram_posts")
      .update({
        status: "error",
        error_message: "WEBHOOK_NOT_CONFIGURED",
        updated_at: new Date().toISOString(),
      })
      .eq("id", post.id);
    return { id: post.id, outcome: "error", reason: "WEBHOOK_NOT_CONFIGURED" };
  }

  // 3. Enviar — passa o post mas com media_url já resolvida (HTTPS)
  const result = await sendToMake(
    webhookUrl,
    { ...post, media_url: resolvedMediaUrl ?? post.media_url },
    origin,
  );

  if (result.ok) {
    await admin
      .from("instagram_posts")
      .update({
        status: "sent_to_buffer",
        posted_at: new Date().toISOString(),
        awaiting_since: new Date().toISOString(),
        error_message: null,
        next_retry_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", post.id);
    await admin.from("post_events").insert({
      post_id: post.id,
      user_id: post.user_id,
      event_type: "sent_to_buffer",
      payload: { http_status: result.status, retry_count: post.retry_count },
    });
    return { id: post.id, outcome: "sent" };
  }

  // 4. Falha — decidir retry ou erro final
  const nextRetryCount = post.retry_count + 1;
  const errorCode = result.errorCode ?? "UNKNOWN";

  if (nextRetryCount > MAX_RETRIES) {
    await admin
      .from("instagram_posts")
      .update({
        status: "error",
        error_message: errorCode,
        retry_count: nextRetryCount,
        next_retry_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", post.id);
    await admin.from("post_events").insert({
      post_id: post.id,
      user_id: post.user_id,
      event_type: "publish_attempt",
      payload: { ok: false, reason: errorCode, retry_count: nextRetryCount, exhausted: true },
    });
    return { id: post.id, outcome: "error", reason: errorCode };
  }

  // Backoff: idx 0 (1ª falha) -> 5min, idx 1 (2ª falha) -> 15min
  const delayMin = RETRY_DELAYS_MIN[Math.min(post.retry_count, RETRY_DELAYS_MIN.length - 1)];
  const nextRetryAt = new Date(Date.now() + delayMin * 60_000).toISOString();

  await admin
    .from("instagram_posts")
    .update({
      status: "scheduled", // volta para fila — será re-pego quando next_retry_at <= now()
      retry_count: nextRetryCount,
      next_retry_at: nextRetryAt,
      error_message: errorCode,
      updated_at: new Date().toISOString(),
    })
    .eq("id", post.id);

  await admin.from("post_events").insert({
    post_id: post.id,
    user_id: post.user_id,
    event_type: "publish_attempt",
    payload: {
      ok: false,
      reason: errorCode,
      retry_count: nextRetryCount,
      next_retry_at: nextRetryAt,
    },
  });

  return { id: post.id, outcome: "retry", reason: errorCode };
}

export const Route = createFileRoute("/api/public/hooks/publish-due-posts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let SUPABASE_URL: string;
        let SERVICE_KEY: string;
        try {
          SUPABASE_URL = envOrThrow("SUPABASE_URL");
          SERVICE_KEY = envOrThrow("SUPABASE_SERVICE_ROLE_KEY");
        } catch (e) {
          return new Response(
            JSON.stringify({ error: (e as Error).message }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        const admin: AdminClient = createClient<Database>(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        // Reserva até 20 posts vencidos atomicamente
        const { data: claimed, error: claimErr } = await admin.rpc("claim_due_posts", {
          _limit: 20,
        });

        if (claimErr) {
          console.error("[publisher] claim_due_posts failed:", claimErr.message);
          return new Response(
            JSON.stringify({ ok: false, error: claimErr.message }),
            { status: 500, headers: { "Content-Type": "application/json" } },
          );
        }

        const posts = (claimed ?? []) as DuePost[];
        if (posts.length === 0) {
          return new Response(
            JSON.stringify({ ok: true, processed: 0, message: "nothing due" }),
            { headers: { "Content-Type": "application/json" } },
          );
        }

        const url = new URL(request.url);
        const origin = url.origin;

        const results = await Promise.all(
          posts.map((p) => processPost(admin, p, origin)),
        );

        const summary = {
          ok: true,
          processed: results.length,
          sent: results.filter((r) => r.outcome === "sent").length,
          retried: results.filter((r) => r.outcome === "retry").length,
          errored: results.filter((r) => r.outcome === "error").length,
          details: results,
        };

        return new Response(JSON.stringify(summary), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
