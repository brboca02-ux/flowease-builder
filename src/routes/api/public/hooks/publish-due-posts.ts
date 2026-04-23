/**
 * Publisher — "Vigia" que detecta posts vencidos e envia ao Make.com.
 *
 * Acionado por pg_cron a cada 1 minuto. Para cada post pronto:
 *   1. Reserva o post (status -> in_transit) atomicamente via claim_due_posts
 *   2. Resolve mídia (bucket path → signed URL) e valida com HEAD
 *   3. Resolve webhook PRIMARY (user_credentials > env MAKE_WEBHOOK_URL)
 *   4. Envia POST assinado (HMAC SHA-256). Se 410/Gone → confirmação dupla
 *      e failover automático para webhook BACKUP.
 *   5. Sucesso → status sent_to_buffer, registra métrica
 *   6. Falha → backoff 5min/15min ou error após 3 tentativas + métrica
 *
 * Endpoint público (/api/public/*) — não requer auth pois é chamado pelo pg_cron.
 */

import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac } from "crypto";
import type { Database } from "@/integrations/supabase/types";
import { assertInternalSecret } from "@/lib/internal-hook-auth.server";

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

interface WebhookEntry {
  id: string;
  url: string;
  slot: "make_primary" | "make_backup" | "global_fallback";
}

const MAX_RETRIES = 3;
const RETRY_DELAYS_MIN = [5, 15];
const FETCH_TIMEOUT_MS = 15_000;

async function recordMetric(
  admin: AdminClient,
  userId: string,
  success: boolean,
  errorCode?: string,
  latencyMs?: number,
): Promise<void> {
  const args: {
    _user_id: string;
    _success: boolean;
    _error_code?: string;
    _latency_ms?: number;
  } = { _user_id: userId, _success: success };
  if (errorCode !== undefined) args._error_code = errorCode;
  if (latencyMs !== undefined) args._latency_ms = latencyMs;
  await admin.rpc("record_publish_metric", args);
}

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

async function resolveMediaUrl(
  admin: AdminClient,
  mediaRef: string,
): Promise<string | null> {
  if (mediaRef.startsWith("https://") || mediaRef.startsWith("http://")) {
    return mediaRef;
  }
  const slash = mediaRef.indexOf("/");
  if (slash <= 0) return null;
  const bucket = mediaRef.slice(0, slash);
  const objectPath = mediaRef.slice(slash + 1);

  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrl(objectPath, 60 * 60 * 24 * 7);

  if (error || !data?.signedUrl) {
    console.error("[publisher] createSignedUrl failed:", error?.message, mediaRef);
    return null;
  }
  return data.signedUrl;
}

interface MediaCheck {
  ok: boolean;
  reason?: string;
  contentType?: string;
  contentLength?: number;
}

/**
 * Valida URL de mídia com retry. Aceita só image/* ou video/*.
 * Retorna detalhes para diagnóstico.
 */
async function validateMediaUrl(url: string): Promise<MediaCheck> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await withTimeout(
        fetch(url, { method: "HEAD", redirect: "follow" }),
        8_000,
      );
      if (!res.ok) {
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, 500 * attempt));
          continue;
        }
        return { ok: false, reason: `HTTP ${res.status}` };
      }
      const ct = res.headers.get("content-type") ?? "";
      const cl = Number(res.headers.get("content-length") ?? "0");
      if (!ct.startsWith("image/") && !ct.startsWith("video/")) {
        return { ok: false, reason: `Content-Type inválido: ${ct}`, contentType: ct };
      }
      if (cl > 0 && cl < 1024) {
        return { ok: false, reason: `Arquivo muito pequeno (${cl} bytes)`, contentLength: cl };
      }
      return { ok: true, contentType: ct, contentLength: cl };
    } catch (err) {
      if (attempt >= 3) {
        return { ok: false, reason: (err as Error).message };
      }
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
  return { ok: false, reason: "validation exhausted" };
}

/**
 * Resolve TODOS webhooks do usuário (primary + backup) + fallback global.
 * Retorna array ordenado por prioridade.
 */
async function resolveWebhooks(
  admin: AdminClient,
  userId: string,
): Promise<WebhookEntry[]> {
  const { data } = await admin
    .from("user_credentials")
    .select("id, label, encrypted_secret, is_valid")
    .eq("user_id", userId)
    .eq("provider", "webhook")
    .in("label", ["make_primary", "make_backup"]);

  const list: WebhookEntry[] = [];
  const rows = (data ?? []) as Array<{
    id: string;
    label: string;
    encrypted_secret: string;
    is_valid: boolean;
  }>;

  // primary primeiro
  const primary = rows.find((r) => r.label === "make_primary" && r.is_valid);
  if (primary?.encrypted_secret?.startsWith("https://")) {
    list.push({ id: primary.id, url: primary.encrypted_secret, slot: "make_primary" });
  }
  const backup = rows.find((r) => r.label === "make_backup" && r.is_valid);
  if (backup?.encrypted_secret?.startsWith("https://")) {
    list.push({ id: backup.id, url: backup.encrypted_secret, slot: "make_backup" });
  }

  // fallback global por último
  const globalUrl = process.env.MAKE_WEBHOOK_URL;
  if (globalUrl) {
    list.push({ id: "global", url: globalUrl, slot: "global_fallback" });
  }
  return list;
}

interface PublishResult {
  ok: boolean;
  status: number;
  errorCode?: string;
  errorMessage?: string;
  latencyMs?: number;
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
  const secret = process.env.MAKE_WEBHOOK_SECRET;
  const signature = secret
    ? createHmac("sha256", secret).update(body).digest("hex")
    : null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "Lovable-Publisher/1.0",
  };
  if (signature) headers["X-Webhook-Signature"] = signature;

  const startedAt = Date.now();
  try {
    const res = await withTimeout(
      fetch(webhookUrl, { method: "POST", headers, body }),
      FETCH_TIMEOUT_MS,
    );
    const latencyMs = Date.now() - startedAt;

    if (res.ok) return { ok: true, status: res.status, latencyMs };

    if (res.status === 410) {
      return { ok: false, status: 410, errorCode: "WEBHOOK_GONE", latencyMs };
    }
    if (res.status === 404) {
      return { ok: false, status: 404, errorCode: "WEBHOOK_NOT_FOUND", latencyMs };
    }
    if (res.status === 429) {
      return { ok: false, status: 429, errorCode: "WEBHOOK_429", latencyMs };
    }
    if (res.status >= 500) {
      return { ok: false, status: res.status, errorCode: "WEBHOOK_5XX", latencyMs };
    }
    return { ok: false, status: res.status, errorCode: "WEBHOOK_4XX", latencyMs };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const msg = (err as Error).message;
    return {
      ok: false,
      status: 0,
      errorCode: "WEBHOOK_TIMEOUT",
      errorMessage: msg,
      latencyMs,
    };
  }
}

/**
 * Verifica se o erro é "webhook morto" (410/404). Para descartar instabilidade
 * momentânea, faz UM ping de validação adicional. Se ainda falhar com mesmo erro,
 * marca a credencial como inválida.
 */
function isWebhookDeadCode(code: string | undefined): boolean {
  return code === "WEBHOOK_GONE" || code === "WEBHOOK_NOT_FOUND";
}

async function confirmDeadAndDisable(
  admin: AdminClient,
  webhook: WebhookEntry,
  post: DuePost,
  origin: string,
): Promise<boolean> {
  // Pequena espera para descartar pico instantâneo
  await new Promise((r) => setTimeout(r, 1500));
  const second = await sendToMake(webhook.url, post, origin);
  if (second.ok) return false; // foi instabilidade — não desabilitar
  if (!isWebhookDeadCode(second.errorCode)) return false;

  // Confirmado morto — desabilita credencial (se for do banco)
  if (webhook.slot !== "global_fallback") {
    await admin
      .from("user_credentials")
      .update({
        is_valid: false,
        last_heartbeat_status: "failed",
        last_heartbeat_at: new Date().toISOString(),
      })
      .eq("id", webhook.id);
  }
  return true;
}

async function processPost(
  admin: AdminClient,
  post: DuePost,
  origin: string,
): Promise<{ id: string; outcome: "sent" | "retry" | "error"; reason?: string }> {
  // 1. Mídia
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
      await recordMetric(admin, post.user_id, false, "MEDIA_INVALID");
      return { id: post.id, outcome: "error", reason: "MEDIA_INVALID" };
    }
    let check = await validateMediaUrl(resolvedMediaUrl);
    if (!check.ok) {
      // Regenera signed URL UMA vez (a anterior pode ter expirado / corrompido)
      console.warn("[publisher] media check falhou, regerando signed URL:", check.reason);
      const regen = await resolveMediaUrl(admin, post.media_url);
      if (regen) {
        resolvedMediaUrl = regen;
        check = await validateMediaUrl(regen);
      }
    }
    if (!check.ok) {
      await admin
        .from("instagram_posts")
        .update({
          status: "error",
          error_message: `MEDIA_EXPIRED: ${check.reason ?? "unknown"}`,
          updated_at: new Date().toISOString(),
        })
        .eq("id", post.id);
      await admin.from("post_events").insert({
        post_id: post.id,
        user_id: post.user_id,
        event_type: "publish_attempt",
        payload: { ok: false, reason: "MEDIA_EXPIRED", detail: check.reason },
      });
      await recordMetric(admin, post.user_id, false, "MEDIA_EXPIRED");
      return { id: post.id, outcome: "error", reason: "MEDIA_EXPIRED" };
    }
  }

  // 2. Webhooks (primary + backup + global)
  const webhooks = await resolveWebhooks(admin, post.user_id);
  if (webhooks.length === 0) {
    await admin
      .from("instagram_posts")
      .update({
        status: "error",
        error_message: "WEBHOOK_NOT_CONFIGURED",
        updated_at: new Date().toISOString(),
      })
      .eq("id", post.id);
    await recordMetric(admin, post.user_id, false, "WEBHOOK_NOT_CONFIGURED");
    return { id: post.id, outcome: "error", reason: "WEBHOOK_NOT_CONFIGURED" };
  }

  // 3. Tenta cada webhook em ordem (primary → backup → global)
  const postWithResolved = { ...post, media_url: resolvedMediaUrl ?? post.media_url };
  let lastResult: PublishResult | null = null;
  let usedSlot: WebhookEntry["slot"] | null = null;

  for (let i = 0; i < webhooks.length; i++) {
    const wh = webhooks[i];
    const result = await sendToMake(wh.url, postWithResolved, origin);
    lastResult = result;
    usedSlot = wh.slot;

    if (result.ok) {
      // Atualiza heartbeat positivo
      if (wh.slot !== "global_fallback") {
        await admin
          .from("user_credentials")
          .update({
            last_heartbeat_status: "ok",
            last_heartbeat_at: new Date().toISOString(),
          })
          .eq("id", wh.id);
      }
      break;
    }

    // 410/404: confirmação dupla + failover
    if (isWebhookDeadCode(result.errorCode) && i < webhooks.length - 1) {
      const dead = await confirmDeadAndDisable(admin, wh, postWithResolved, origin);
      if (dead) {
        await admin.from("post_events").insert({
          post_id: post.id,
          user_id: post.user_id,
          event_type: "publish_attempt",
          payload: { from_slot: wh.slot, to_slot: webhooks[i + 1].slot, code: result.errorCode },
        });
        // continua o loop pra tentar o próximo
        continue;
      }
      // Não estava morto — instabilidade momentânea, sai do loop
      break;
    }
    // Outros erros — não é caso de failover, sai do loop
    break;
  }

  if (lastResult?.ok) {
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
      payload: {
        http_status: lastResult.status,
        retry_count: post.retry_count,
        webhook_slot: usedSlot,
      },
    });
    await recordMetric(admin, post.user_id, true, undefined, lastResult?.latencyMs);
    return { id: post.id, outcome: "sent" };
  }

  // 4. Todas as tentativas falharam — decidir retry ou erro final
  const errorCode = lastResult?.errorCode ?? "UNKNOWN";
  const nextRetryCount = post.retry_count + 1;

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
      payload: {
        ok: false,
        reason: errorCode,
        retry_count: nextRetryCount,
        exhausted: true,
        webhook_slot: usedSlot,
      },
    });
    await recordMetric(admin, post.user_id, false, errorCode, lastResult?.latencyMs);
    return { id: post.id, outcome: "error", reason: errorCode };
  }

  const delayMin = RETRY_DELAYS_MIN[Math.min(post.retry_count, RETRY_DELAYS_MIN.length - 1)];
  const nextRetryAt = new Date(Date.now() + delayMin * 60_000).toISOString();

  await admin
    .from("instagram_posts")
    .update({
      status: "scheduled",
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
      webhook_slot: usedSlot,
    },
  });

  await recordMetric(admin, post.user_id, false, errorCode, lastResult?.latencyMs);

  return { id: post.id, outcome: "retry", reason: errorCode };
}

export const Route = createFileRoute("/api/public/hooks/publish-due-posts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const internalAuth = await assertInternalSecret(request);
        if (!internalAuth.ok) return internalAuth.response;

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
