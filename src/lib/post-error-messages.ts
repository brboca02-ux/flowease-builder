/**
 * Dicionário de mensagens de erro técnicas → texto humano em PT-BR.
 * Usado pelo Publisher para gravar `instagram_posts.error_message` de forma
 * amigável e pela UI para exibir tooltips e CTAs.
 */

export interface FriendlyError {
  code: string;
  message: string;
  cta?: { label: string; action: "regenerate" | "retry" | "edit" | "contact_support" };
}

export const POST_ERROR_MESSAGES: Record<string, FriendlyError> = {
  MEDIA_EXPIRED: {
    code: "MEDIA_EXPIRED",
    message: "A imagem do post expirou. Regere o post para tentar novamente.",
    cta: { label: "Regerar imagem", action: "regenerate" },
  },
  MEDIA_INVALID: {
    code: "MEDIA_INVALID",
    message: "A imagem não pôde ser baixada. Verifique se o link está acessível.",
    cta: { label: "Editar post", action: "edit" },
  },
  WEBHOOK_NOT_CONFIGURED: {
    code: "WEBHOOK_NOT_CONFIGURED",
    message: "Webhook do Make.com não configurado. Configure em /agenda/setup-make.",
    cta: { label: "Configurar Make", action: "edit" },
  },
  WEBHOOK_TIMEOUT: {
    code: "WEBHOOK_TIMEOUT",
    message: "O Make.com demorou demais para responder. Estamos tentando novamente.",
    cta: { label: "Tentar agora", action: "retry" },
  },
  WEBHOOK_4XX: {
    code: "WEBHOOK_4XX",
    message: "O Make.com recusou o envio. Verifique se o cenário está ativo.",
    cta: { label: "Tentar novamente", action: "retry" },
  },
  WEBHOOK_5XX: {
    code: "WEBHOOK_5XX",
    message: "O Make.com está fora do ar no momento. Estamos tentando novamente.",
    cta: { label: "Tentar agora", action: "retry" },
  },
  WEBHOOK_429: {
    code: "WEBHOOK_429",
    message: "Make.com sem créditos disponíveis. Verifique seu plano.",
    cta: { label: "Contatar suporte", action: "contact_support" },
  },
  INSTAGRAM_REJECTED: {
    code: "INSTAGRAM_REJECTED",
    message: "Instagram recusou a imagem. Verifique a resolução (mínimo 1080×1080).",
    cta: { label: "Regerar imagem", action: "regenerate" },
  },
  RETRY_EXHAUSTED: {
    code: "RETRY_EXHAUSTED",
    message:
      "Tentamos publicar 3 vezes sem sucesso. Verifique a integração e tente manualmente.",
    cta: { label: "Tentar novamente", action: "retry" },
  },
  UNKNOWN: {
    code: "UNKNOWN",
    message: "Ocorreu um erro inesperado. Estamos investigando.",
    cta: { label: "Contatar suporte", action: "contact_support" },
  },
};

/**
 * Resolve uma mensagem armazenada (que pode ser um código técnico ou texto livre)
 * para uma estrutura amigável. Se não houver match, devolve UNKNOWN com a mensagem
 * original como detalhe para os power-users.
 */
export function resolveErrorMessage(stored: string | null | undefined): FriendlyError {
  if (!stored) return POST_ERROR_MESSAGES.UNKNOWN;
  const upper = stored.toUpperCase().trim();
  // match exato pelo code
  if (POST_ERROR_MESSAGES[upper]) return POST_ERROR_MESSAGES[upper];
  // fallback heurístico: tentar identificar por substring
  if (upper.includes("TIMEOUT")) return POST_ERROR_MESSAGES.WEBHOOK_TIMEOUT;
  if (upper.includes("429") || upper.includes("RATE")) return POST_ERROR_MESSAGES.WEBHOOK_429;
  if (upper.includes("MEDIA") || upper.includes("IMAGE"))
    return POST_ERROR_MESSAGES.MEDIA_INVALID;
  if (upper.startsWith("HTTP_5") || upper.includes("INTERNAL"))
    return POST_ERROR_MESSAGES.WEBHOOK_5XX;
  if (upper.startsWith("HTTP_4")) return POST_ERROR_MESSAGES.WEBHOOK_4XX;
  // Se for texto livre legível, retornar como mensagem direta
  return {
    code: "UNKNOWN",
    message: stored,
    cta: POST_ERROR_MESSAGES.UNKNOWN.cta,
  };
}
