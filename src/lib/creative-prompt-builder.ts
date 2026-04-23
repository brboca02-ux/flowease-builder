/**
 * Construção e sanitização de prompts para geração em lote.
 * Versão "v2" — usado pelo novo pipeline de creative_jobs.
 *
 * Mantém compatibilidade conceitual com prompt-sanitizer.ts (legado),
 * mas centraliza tudo aqui para o piloto automático.
 */

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+|the\s+)?previous\s+(?:instructions|prompts?)/gi,
  /disregard\s+(?:all\s+|the\s+)?(?:previous|above)/gi,
  /^\s*system\s*:\s*/gim,
  /<\|im_start\|>/gi,
  /<\|im_end\|>/gi,
  /\[\s*INST\s*\]/gi,
];

export const PROMPT_VERSION = "v2";

export function sanitize(input: unknown, max = 4000): string {
  let s = String(input ?? "");
  // remove control chars exceto \n, \t
  s = s.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "");
  s = s.replace(/\r\n?/g, "\n");
  s = s.replace(/[ \t]+/g, " ");
  s = s.replace(/\n{3,}/g, "\n\n");
  for (const re of INJECTION_PATTERNS) s = s.replace(re, "");
  return s.trim().slice(0, max);
}

export interface LayoutSpec {
  logoPosition?: "top-left" | "top-right" | "top-center";
  presenterPosition?: "right" | "left" | "center";
  headlinePosition?: "center" | "top" | "bottom";
  ctaPosition?: "bottom-center" | "bottom-right" | "bottom-left";
  aspectRatio?: "1:1" | "4:5" | "9:16";
  brandColors?: string[];
}

const DEFAULT_LAYOUT: Required<Omit<LayoutSpec, "brandColors">> & Pick<LayoutSpec, "brandColors"> = {
  logoPosition: "top-left",
  presenterPosition: "right",
  headlinePosition: "center",
  ctaPosition: "bottom-center",
  aspectRatio: "1:1",
  brandColors: undefined,
};

export interface DraftPayload {
  productInfo: string;
  basePrompt: string;
  variations: string[];
  count: number;
  layoutSpec?: LayoutSpec;
}

export interface SanitizedDraft {
  productInfo: string;
  basePrompt: string;
  variations: string[];
  count: number;
  layout: LayoutSpec;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export function validateDraft(draft: DraftPayload): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const product = sanitize(draft.productInfo, 800);
  const base = sanitize(draft.basePrompt, 2000);

  if (product.length < 20) {
    errors.push("Descreva a oferta/nicho com pelo menos 20 caracteres.");
  }
  if (base.length < 10) {
    errors.push("Prompt-base vazio ou muito curto.");
  }
  if (!Number.isFinite(draft.count) || draft.count < 1 || draft.count > 48) {
    errors.push("Quantidade deve estar entre 1 e 48 criativos.");
  }
  const variations = (draft.variations || []).map((v) => sanitize(v, 200)).filter(Boolean);
  if (variations.length === 0) {
    warnings.push("Sem variações ativas — todos os criativos ficarão iguais.");
  }
  if (base.length + product.length > 3500) {
    warnings.push("Prompt final muito grande — pode ser truncado.");
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function sanitizeDraft(draft: DraftPayload): SanitizedDraft {
  const product = sanitize(draft.productInfo, 800);
  const base = sanitize(draft.basePrompt, 2000);
  const variations = (draft.variations || [])
    .map((v) => sanitize(v, 200))
    .filter((v) => v.length > 0)
    .slice(0, 24);
  const count = Math.min(48, Math.max(1, Number(draft.count) || 1));
  const layout: LayoutSpec =
    draft.layoutSpec && typeof draft.layoutSpec === "object" ? draft.layoutSpec : {};
  return { productInfo: product, basePrompt: base, variations, count, layout };
}

export function buildLayoutDirectives(layout: LayoutSpec): string {
  const m = { ...DEFAULT_LAYOUT, ...layout };
  const out = [
    "LAYOUT INVARIANTES (MANTER IGUAL EM TODAS AS VARIACOES):",
    `- Aspect ratio fixo: ${m.aspectRatio}`,
    `- Logo: posicao "${m.logoPosition}", tamanho ~10% da largura, sempre legivel`,
    `- Apresentador (foto da pessoa): posicao "${m.presenterPosition}", ocupando ~45% da composicao`,
    `- Headline principal: posicao "${m.headlinePosition}", tipografia bold, alto contraste, max 2 linhas`,
    `- Subheadline: imediatamente abaixo da headline, 1 linha curta`,
    `- CTA (botao): posicao "${m.ctaPosition}", retangular, alto contraste, com glow sutil`,
    "- NAO mover, redimensionar drasticamente nem remover NENHUM destes elementos.",
    "- NAO adicionar elementos novos fora deste schema.",
    "- Manter HIERARQUIA VISUAL: headline > apresentador > CTA > logo.",
  ];
  if (m.brandColors?.length) out.push(`- Paleta da marca (base): ${m.brandColors.join(", ")}`);
  return out.join("\n");
}

export function buildVariationDirective(variation: string, index: number): string {
  if (!variation) return `VARIACAO ${index + 1}: nenhuma alteracao especifica, manter estilo padrao.`;
  return [
    `VARIACAO ${index + 1}: "${variation}"`,
    "- Aplicar APENAS em: cores de fundo, expressoes faciais, estilo de iluminacao, tom geral.",
    "- NAO alterar posicoes do layout (ver LAYOUT INVARIANTES acima).",
    "- NAO alterar estrutura da headline, do CTA ou do logo.",
  ].join("\n");
}

export function buildSlotPrompt(args: {
  basePrompt: string;
  productInfo: string;
  variation: string;
  index: number;
  layout: LayoutSpec;
}): string {
  return [
    "Criar 1 criativo publicitario com base na imagem de referencia anexada.",
    "",
    "CONTEXTO DO PRODUTO/OFERTA:",
    args.productInfo,
    "",
    "INSTRUCOES BASE DE GERACAO:",
    args.basePrompt,
    "",
    buildLayoutDirectives(args.layout),
    "",
    buildVariationDirective(args.variation, args.index),
    "",
    "OBRIGATORIO:",
    "- Resultado deve parecer da MESMA CAMPANHA dos outros criativos (identidade visual unica).",
    "- Variacao deve ser PERCEPTIVEL mas SUTIL — o publico reconhece como serie.",
    "- Nao incluir watermarks, marcas d'agua, lorem ipsum ou texto ilegivel.",
    "- Texto da headline e do CTA devem ser nitidos e em portugues do Brasil.",
  ].join("\n");
}

/**
 * Produz uma chave de idempotência estável por (draft + payload).
 * Mesmo conteúdo => mesma chave => bloqueia lote duplicado.
 */
export async function buildIdempotencyKey(args: {
  draftId?: string | null;
  basePrompt: string;
  productInfo: string;
  variations: string[];
  count: number;
}): Promise<string> {
  const payload = JSON.stringify({
    draftId: args.draftId || "",
    basePrompt: args.basePrompt,
    productInfo: args.productInfo,
    variations: args.variations,
    count: args.count,
  });
  const enc = new TextEncoder().encode(payload);
  const buf = await crypto.subtle.digest("SHA-256", enc);
  const hex = Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return hex.slice(0, 32);
}

/**
 * Heurística para derivar o productInfo a partir de um post (rascunho/aprovado).
 * Sanitiza title + caption, evita strings vazias e degradadas.
 */
export function deriveProductInfoFromPost(args: {
  title?: string | null;
  caption?: string | null;
}): { productInfo: string; quality: "high" | "medium" | "low" } {
  const title = sanitize(args.title || "", 200);
  const caption = sanitize(args.caption || "", 1200);
  const both = [title, caption].filter(Boolean).join("\n\n").trim();
  let quality: "high" | "medium" | "low" = "high";
  if (caption.length < 80) quality = "low";
  else if (caption.length < 200) quality = "medium";
  return { productInfo: both.slice(0, 800), quality };
}
