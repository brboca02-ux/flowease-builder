/**
 * Validador compartilhado para endpoints internos chamados por pg_cron.
 *
 * O cron envia o header `X-Internal-Secret` lendo do Vault interno
 * (função `internal.get_hook_secret()`); o servidor valida via RPC
 * `verify_internal_hook_secret()` (security definer, restrito a
 * service_role) que compara em tempo constante e nunca expõe o valor.
 *
 * Returns:
 *   - { ok: true }              → segredo válido, pode prosseguir
 *   - { ok: false, status, body } → resposta pronta a devolver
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

/**
 * Valida X-Internal-Secret. Usar no início de qualquer handler chamado por cron.
 *
 * @example
 *   const auth = await assertInternalSecret(request);
 *   if (!auth.ok) return auth.response;
 */
export async function assertInternalSecret(request: Request): Promise<InternalAuthResult> {
  const candidate = request.headers.get("x-internal-secret");
  if (!candidate || candidate.length < 16 || candidate.length > 256) {
    return {
      ok: false,
      response: jsonResponse(401, { error: "missing_or_invalid_secret" }),
    };
  }

  const { data, error } = await supabaseAdmin.rpc("verify_internal_hook_secret", {
    _candidate: candidate,
  });

  if (error) {
    console.error("[internal-hook-auth] verify rpc failed:", error.message);
    return {
      ok: false,
      response: jsonResponse(500, { error: "secret_verification_failed" }),
    };
  }

  if (data !== true) {
    return {
      ok: false,
      response: jsonResponse(401, { error: "unauthorized" }),
    };
  }

  return { ok: true };
}
