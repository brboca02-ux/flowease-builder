// Generic webhook handler — POST/GET/PUT to any HTTPS endpoint, with retry.
import { ExecutionError } from "../errorCodes";
import { retry } from "../retryPolicy";

const TIMEOUT_MS = 10_000;

export interface WebhookConfig {
  url?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  headers?: Record<string, string>;
  bodyTemplate?: string; // JSON template with {{var}} placeholders
}

export interface WebhookOutput {
  status: number;
  statusText: string;
  responseBody: unknown;
  durationMs: number;
}

function interpolateBody(template: string, ctx: Record<string, unknown>): string {
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, path: string) => {
    const parts = path.split(".");
    let cur: unknown = ctx;
    for (const p of parts) {
      if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
        cur = (cur as Record<string, unknown>)[p];
      } else {
        return "";
      }
    }
    if (typeof cur === "string") return cur.replace(/"/g, '\\"');
    return JSON.stringify(cur ?? null).slice(1, -1);
  });
}

export async function executeWebhook(
  config: WebhookConfig,
  upstream: Record<string, unknown>,
): Promise<WebhookOutput> {
  const url = (config.url ?? "").trim();
  if (!url) throw new ExecutionError("MISSING_CONFIG", "URL do webhook não informada.");
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ExecutionError("INVALID_URL", `URL inválida: ${url}`);
  }
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new ExecutionError("INVALID_URL", "Apenas http(s) é suportado.");
  }

  const method = config.method ?? "POST";
  let bodyStr: string | undefined;
  if (method !== "GET" && method !== "DELETE") {
    if (config.bodyTemplate) {
      bodyStr = interpolateBody(config.bodyTemplate, upstream);
    } else {
      bodyStr = JSON.stringify(upstream);
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "User-Agent": "AutoFlow/1.0",
    ...(config.headers ?? {}),
  };

  const start = Date.now();
  return await retry(
    async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch(url, { method, headers, body: bodyStr, signal: ctrl.signal });
      } catch (err) {
        clearTimeout(timer);
        if ((err as Error).name === "AbortError") {
          throw new ExecutionError("TIMEOUT", `Timeout (${TIMEOUT_MS}ms) no webhook.`);
        }
        throw new ExecutionError("NETWORK_ERROR", (err as Error).message, err);
      }
      clearTimeout(timer);

      if (res.status >= 500 || res.status === 429) {
        // retryable
        throw new ExecutionError(
          "UPSTREAM_ERROR",
          `Webhook retornou ${res.status} (será retentado).`,
        );
      }

      const ct = res.headers.get("content-type") ?? "";
      const responseBody: unknown = ct.includes("application/json")
        ? await res.json().catch(() => null)
        : await res.text();

      if (!res.ok) {
        throw new ExecutionError(
          "UPSTREAM_ERROR",
          `Webhook respondeu ${res.status}: ${typeof responseBody === "string" ? responseBody.slice(0, 200) : JSON.stringify(responseBody).slice(0, 200)}`,
        );
      }

      return {
        status: res.status,
        statusText: res.statusText,
        responseBody,
        durationMs: Date.now() - start,
      };
    },
    {
      maxAttempts: 3,
      baseDelayMs: 1000,
      shouldRetry: (err) =>
        err instanceof ExecutionError &&
        (err.code === "UPSTREAM_ERROR" || err.code === "TIMEOUT" || err.code === "NETWORK_ERROR"),
    },
  );
}
