/**
 * Validador compartilhado para endpoints internos chamados por pg_cron.
 *
 * O cron envia o header `X-Internal-Secret` lendo do Vault interno
 * (função `internal.get_hook_secret()`); o servidor valida via RPC
 * `verify_internal_hook_secret()` (security definer) que compara em
 * tempo constante e nunca expõe o valor.
 *
 * Returns:
 *   - { ok: true }                → segredo válido, pode prosseguir
 *   - { ok: false, response }     → resposta pronta a devolver (401/500)
 *
 * Logs estruturados (prefixo [internal-hook-auth]) registram tentativas
 * inválidas com IP, path e motivo — sem nunca logar o segredo recebido.
 */

import { supabaseAdmin } from "@/integrations/supabase/client.server";

interface ValidOk {
  ok: true;
}
interface ValidFail {
  ok: false;
  response: Response;
}
export type InternalAuthResult = ValidOk | ValidFail;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function clientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    (request.headers.get("x-forwarded-for") ?? "").split(",")[0]?.trim() ||
    "unknown"
  );
}

function logFailure(
  request: Request,
  reason: string,
  extra?: Record<string, unknown>,
): void {
  let path = "<unknown>";
  try {
    path = new URL(request.url).pathname;
  } catch {
    /* ignore */
  }
  console.warn(
    JSON.stringify({
      tag: "internal-hook-auth",
      level: "warn",
      event: "auth_failed",
      reason,
      path,
      ip: clientIp(request),
      ua: request.headers.get("user-agent")?.slice(0, 200) ?? null,
      at: new Date().toISOString(),
      ...(extra ?? {}),
    }),
  );
}

/**
 * Valida X-Internal-Secret. Use no início de qualquer handler chamado por cron.
 *
 * @example
 *   const auth = await assertInternalSecret(request);
 *   if (!auth.ok) return auth.response;
 */
export async function assertInternalSecret(
  request: Request,
): Promise<InternalAuthResult> {
  const candidate = request.headers.get("x-internal-secret");

  if (!candidate) {
    logFailure(request, "missing_header");
    return {
      ok: false,
      response: jsonResponse(401, { error: "missing_or_invalid_secret" }),
    };
  }

  if (candidate.length < 16 || candidate.length > 256) {
    logFailure(request, "invalid_length", { length: candidate.length });
    return {
      ok: false,
      response: jsonResponse(401, { error: "missing_or_invalid_secret" }),
    };
  }

  const { data, error } = await supabaseAdmin.rpc(
    "verify_internal_hook_secret",
    { _candidate: candidate },
  );

  if (error) {
    console.error(
      JSON.stringify({
        tag: "internal-hook-auth",
        level: "error",
        event: "rpc_failed",
        message: error.message,
        at: new Date().toISOString(),
      }),
    );
    return {
      ok: false,
      response: jsonResponse(500, { error: "secret_verification_failed" }),
    };
  }

  if (data !== true) {
    logFailure(request, "rejected_by_rpc");
    return {
      ok: false,
      response: jsonResponse(401, { error: "unauthorized" }),
    };
  }

  return { ok: true };
}

/**
 * Helper para chamadas server-side (de um handler para outro). Devolve um
 * Headers Init que inclui o segredo lido do env (mesmo valor que o cron envia).
 *
 * IMPORTANT: este helper é APENAS para uso server-side. Nunca exponha o
 * INTERNAL_HOOK_SECRET ao bundle do cliente.
 */
export function withInternalSecretHeaders(
  base: Record<string, string> = {},
): Record<string, string> {
  const secret = process.env.INTERNAL_HOOK_SECRET;
  if (!secret) {
    throw new Error(
      "INTERNAL_HOOK_SECRET ausente no ambiente — endpoints internos não podem ser chamados.",
    );
  }
  return {
    "Content-Type": "application/json",
    ...base,
    "X-Internal-Secret": secret,
  };
}
