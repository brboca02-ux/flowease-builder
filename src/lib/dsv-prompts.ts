/**
 * DSV Prompt Generators — paleta Azul Marinho (#0A1F44) + Dourado (#C9A227).
 *
 * - buildImagePrompt: prompt pronto para Nano Banana / Midjourney / DALL-E
 * - buildHeygenScript: roteiro para HeyGen (Reels / Avatar)
 * - enrichHashtags: injeta tags-âncora DSV + tags contextuais (Serasa/Score)
 */
import type { Post } from "@/lib/agenda-api";

const BRAND = {
  navy: "#0A1F44",
  gold: "#C9A227",
  account: "DSV Soluções",
};

/** Tags-âncora obrigatórias da marca DSV. */
export const DSV_ANCHOR_TAGS = [
  "#RecuperacaoDeCredito",
  "#DSVSolucoes",
  "#NomeLimpo",
] as const;

/** Mapeamento contextual: palavra-chave no texto → tags adicionais. */
const CONTEXT_TAGS: { match: RegExp; tags: string[] }[] = [
  { match: /\bserasa\b/i, tags: ["#Serasa", "#ConsultaSerasa"] },
  { match: /\bscore\b|pontua[cç][aã]o/i, tags: ["#ScoreDeCredito", "#AumentarScore"] },
  { match: /spc\b/i, tags: ["#SPC", "#NomeNoSPC"] },
  { match: /d[ií]vida|inadimpl[eê]ncia/i, tags: ["#DividasZero", "#OrganizacaoFinanceira"] },
  { match: /financiamento|empr[eé]stimo/i, tags: ["#Financiamento", "#CreditoSaudavel"] },
  { match: /cart[aã]o de cr[eé]dito/i, tags: ["#CartaoDeCredito", "#LimiteAprovado"] },
];

/** Detecta tema do post a partir do título/caption para o prompt visual. */
function detectTheme(post: Post): string {
  const text = `${post.title ?? ""} ${post.caption}`.toLowerCase();
  if (/d[ií]vida|vermelho|inadimpl/.test(text)) {
    return "A golden key unlocking a dark obsidian vault, breaking chains around it";
  }
  if (/score|pontua[cç][aã]o/.test(text)) {
    return "An ascending golden bar chart with a navy-blue arrow shooting upward, symbolizing score growth";
  }
  if (/serasa|consulta/.test(text)) {
    return "A clean digital dashboard with a golden checkmark over a credit profile silhouette";
  }
  if (/blindagem|prote[cç][aã]o|seguran[cç]a/.test(text)) {
    return "A polished golden shield protecting a navy-blue document, soft halo of light around it";
  }
  if (/limpeza|limpar nome|nome limpo/.test(text)) {
    return "A gleaming golden brush sweeping away dark clouds from a clean white name plate";
  }
  if (/liberdade|conquista|sair do vermelho/.test(text)) {
    return "A person silhouette walking from darkness into golden light, navy-blue gradient background";
  }
  return "An elegant minimalist composition with a single golden geometric icon centered over a deep navy background";
}

function scriptTone(category: string | null | undefined): string {
  switch (category) {
    case "sales":
      return "Firme, persuasiva, com urgência controlada";
    case "inspirational":
      return "Empática, calorosa, motivacional";
    case "engagement":
      return "Conversacional, curiosa, próxima";
    case "educational":
    default:
      return "Didática, clara, com autoridade profissional";
  }
}

export function buildImagePrompt(post: Post): string {
  const theme = detectTheme(post);
  const headline = (post.title ?? post.caption.slice(0, 60)).replace(/["\n]/g, " ").trim();

  return [
    `Professional 3D render, dark navy blue (${BRAND.navy}) and polished gold (${BRAND.gold}) color palette.`,
    `${theme}.`,
    `Cinematic lighting, soft golden rim-light, minimalist corporate composition, 8k resolution.`,
    `Clear empty space at the top for headline overlay (no text in image).`,
    `Style: ${BRAND.account} Premium — sober, trustworthy, aspirational.`,
    `Mood reference: "${headline}".`,
    `Aspect ratio 4:5 (Instagram feed). No logos, no watermarks, no human faces unless silhouette.`,
  ].join(" ");
}

export function buildHeygenScript(post: Post): string {
  const tone = scriptTone(post.content_category);
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  const firstParagraph =
    post.caption.split("\n").find((l) => l.trim().length > 20)?.trim() ?? post.caption.slice(0, 200);

  return `🎬 ROTEIRO HEYGEN — ${BRAND.account}
Duração: 25-30 segundos
Tom de voz: ${tone}
Avatar: Corporativo elegante, fundo de escritório moderno em tons azul marinho.
Legendas: Cor dourada (${BRAND.gold}), fonte sans-serif bold.

═══════════════════════════════════════
[HOOK — 0-3s] (olhar direto na câmera)
"${headline}"

[VALOR — 4-20s] (gestos suaves, expressão segura)
${firstParagraph}

[CTA — 21-28s] (sorriso leve + close in)
"Na ${BRAND.account}, a gente limpa seu nome com estratégia — não com sorte.
Chama no direct e descobre o caminho."

[ENCERRAMENTO VISUAL — 28-30s]
Logo dourada da DSV sobre fundo navy, com tagline:
"DSV Soluções — Liberdade Financeira de Verdade."
═══════════════════════════════════════`;
}

/**
 * Enriquece hashtags injetando âncoras DSV + tags contextuais detectadas no texto.
 * Não duplica tags já presentes (case-insensitive).
 */
export function enrichHashtags(
  current: string[],
  caption: string,
  title?: string | null,
): { final: string[]; added: string[] } {
  const text = `${title ?? ""} ${caption}`;
  const lowercaseSet = new Set(current.map((t) => t.toLowerCase()));
  const added: string[] = [];

  function maybeAdd(tag: string) {
    const t = tag.startsWith("#") ? tag : `#${tag}`;
    if (!lowercaseSet.has(t.toLowerCase())) {
      lowercaseSet.add(t.toLowerCase());
      added.push(t);
    }
  }

  for (const tag of DSV_ANCHOR_TAGS) maybeAdd(tag);

  for (const { match, tags } of CONTEXT_TAGS) {
    if (match.test(text)) {
      for (const tag of tags) maybeAdd(tag);
    }
  }

  const final = [...current, ...added];
  return { final, added };
}
