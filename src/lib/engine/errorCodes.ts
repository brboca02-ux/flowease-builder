// Granular error codes for execution. Always paired with a human PT-BR message.

export type ExecutionErrorCode =
  | "MISSING_CONFIG"
  | "INVALID_URL"
  | "SCHEMA_MISMATCH"
  | "MISSING_CREDENTIAL"
  | "AUTH_EXPIRED"
  | "RATE_LIMIT_RISK"
  | "ORPHAN_NODE"
  | "CYCLE_DETECTED"
  | "UNSUPPORTED_IN_PRODUCTION"
  | "EMPTY_RESULT"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "UPSTREAM_ERROR"
  | "OPENAI_429"
  | "OPENAI_402"
  | "INTERNAL_ERROR";

export const errorMessages: Record<ExecutionErrorCode, string> = {
  MISSING_CONFIG: "Configuração obrigatória ausente neste nó.",
  INVALID_URL: "A URL informada é inválida ou inacessível.",
  SCHEMA_MISMATCH: "A saída do nó anterior não bate com o que este nó espera.",
  MISSING_CREDENTIAL: "Este nó precisa de uma credencial e nenhuma foi configurada.",
  AUTH_EXPIRED: "A credencial existe mas está inválida ou expirada.",
  RATE_LIMIT_RISK: "Estimativa: este workflow pode ultrapassar o limite gratuito da API.",
  ORPHAN_NODE: "Este nó não está conectado ao fluxo.",
  CYCLE_DETECTED: "O fluxo tem um ciclo — não há ordem possível para executar.",
  UNSUPPORTED_IN_PRODUCTION:
    "Este tipo de nó ainda não roda em produção (apenas simulação).",
  EMPTY_RESULT: "O nó executou mas não retornou nenhum item.",
  TIMEOUT: "A chamada demorou mais do que o limite e foi abortada.",
  NETWORK_ERROR: "Erro de rede ao chamar o serviço externo.",
  UPSTREAM_ERROR: "O serviço externo respondeu com erro.",
  OPENAI_429: "OpenAI: limite de requisições atingido (429).",
  OPENAI_402: "OpenAI/Lovable AI: créditos esgotados. Adicione saldo no workspace.",
  INTERNAL_ERROR: "Erro interno inesperado.",
};

export class ExecutionError extends Error {
  constructor(
    public readonly code: ExecutionErrorCode,
    message?: string,
    public readonly cause?: unknown,
  ) {
    super(message ?? errorMessages[code]);
    this.name = "ExecutionError";
  }
}
