/**
 * AutoPilot — Status canônico (fonte única de verdade).
 *
 * O banco tem CHECK constraint em autopilot_runs.status que aceita apenas
 * os valores de {@link AutopilotRunStatus}. Qualquer outro valor (ex:
 * 'completed', 'error') causa violação do constraint no INSERT/UPDATE.
 *
 * Use SEMPRE estas constantes em vez de strings literais para evitar
 * regressões silenciosas (o pior tipo: a UI acha que está rodando e o
 * banco rejeitou a escrita).
 */

export const AUTOPILOT_RUN_STATUSES = [
  "running",
  "success",
  "partial",
  "failed",
] as const;

export type AutopilotRunStatus = (typeof AUTOPILOT_RUN_STATUSES)[number];

/**
 * Status que indicam "algo deu errado e o usuário precisa saber".
 * Usado para filtros de banner/alerta.
 */
export const AUTOPILOT_RUN_ERROR_STATUSES: readonly AutopilotRunStatus[] = [
  "failed",
  "partial",
] as const;

/**
 * Status que indicam "ainda em andamento".
 */
export const AUTOPILOT_RUN_ACTIVE_STATUSES: readonly AutopilotRunStatus[] = [
  "running",
] as const;

/**
 * Mapeia status legados/alternativos para os canônicos.
 * Usado defensivamente ao ler dados (nunca ao escrever).
 */
export function normalizeRunStatus(raw: string | null | undefined): AutopilotRunStatus {
  if (!raw) return "failed";
  const lower = raw.toLowerCase();
  if ((AUTOPILOT_RUN_STATUSES as readonly string[]).includes(lower)) {
    return lower as AutopilotRunStatus;
  }
  // Legados conhecidos
  if (lower === "completed" || lower === "done" || lower === "ok") return "success";
  if (lower === "error" || lower === "errored" || lower === "exception") return "failed";
  return "failed";
}

/**
 * True se o status representa uma falha que o usuário precisa ver.
 */
export function isErrorStatus(status: string | null | undefined): boolean {
  const s = normalizeRunStatus(status);
  return AUTOPILOT_RUN_ERROR_STATUSES.includes(s);
}

/**
 * Copy para exibição no UI. NÃO usar como chave.
 */
export const AUTOPILOT_STATUS_LABEL: Record<AutopilotRunStatus, string> = {
  running: "Executando",
  success: "Sucesso",
  partial: "Sucesso parcial",
  failed: "Falhou",
};

/**
 * Sentinelas de triggered_by (coluna também CHECK-constrained no banco).
 */
export const AUTOPILOT_TRIGGER_VALUES = [
  "cron",
  "manual",
  "lazy_check",
] as const;

export type AutopilotTrigger = (typeof AUTOPILOT_TRIGGER_VALUES)[number];
