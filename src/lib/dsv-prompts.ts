/**
 * DSV Prompt Generators — paleta Azul Marinho (#0A1F44) + Dourado (#C9A227).
 *
 * - buildImagePrompt: prompt pronto para Nano Banana / Midjourney / DALL-E (com modo "fear" para Curva do Medo)
 * - buildHeygenScript: roteiro para HeyGen (Reels / Avatar)
 * - buildReelsScript: roteiro Hook/Body/CTA específico para Reels (15-30s)
 * - buildCarouselScript: roteiro estruturado de 7 slides para Carrossel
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

export type ImagePromptMode = "default" | "fear" | "fear_curve";

export function buildImagePrompt(post: Post, mode: ImagePromptMode = "default"): string {
  const theme = detectTheme(post);
  const headline = (post.title ?? post.caption.slice(0, 60)).replace(/["\n]/g, " ").trim();

  if (mode === "fear") {
    return [
      `Cinematic 3D render with HEAVY DRAMATIC TENSION, dark navy blue (${BRAND.navy}) and polished gold (${BRAND.gold}) palette.`,
      `Visual metaphors of financial pressure: locked bank vault gates, dark heavy chains, dramatic deep shadows, a single golden key falling, tense atmosphere of debt and pressure.`,
      `Low-key lighting, harsh side rim-light in gold, oppressive mood that suggests urgency.`,
      `Clear empty space at the top for headline overlay (no text in image).`,
      `Style: ${BRAND.account} — dramatic, urgent, awakening.`,
      `Mood reference: "${headline}".`,
      `Aspect ratio 4:5 (Instagram feed). No logos, no watermarks, no human faces unless silhouette.`,
    ].join(" ");
  }

  if (mode === "fear_curve") {
    return [
      `Cinematic split composition, dark navy blue (${BRAND.navy}) on the LEFT half (financial darkness, heavy shadows, locked vault, chains) transitioning to INTENSE GOLDEN LIGHT (${BRAND.gold}) on the RIGHT half (open path, golden key, soft glow of salvation).`,
      `Strong dramatic contrast between the two halves — visualizing the journey from debt darkness to DSV salvation.`,
      `8k cinematic lighting, sharp focus, oppressive on the left, hopeful on the right.`,
      `Clear empty space at the top for headline overlay (no text in image).`,
      `Style: ${BRAND.account} Premium — Curva do Medo, before/after emotional arc.`,
      `Mood reference: "${headline}".`,
      `Aspect ratio 4:5 (Instagram feed). No logos, no watermarks, no human faces unless silhouette.`,
    ].join(" ");
  }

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

/** Roteiro estruturado para Reels (Hook / Body / CTA) — versão curta e agressiva. */
export function buildReelsScript(post: Post): string {
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  const body =
    post.caption.split("\n").find((l) => l.trim().length > 20)?.trim() ?? post.caption.slice(0, 200);

  return `🎬 ROTEIRO REELS — ${BRAND.account}
Duração: 15-30s · Vertical 9:16 · Legendas douradas (${BRAND.gold})

═══════════════════════════════════════
[HOOK 0-3s] — TEXTO NA TELA + VOZ FIRME
"Pare tudo! ${headline}"
👉 Frame: rosto sério em close, fundo navy, pulse dourado.

[BODY 4-20s] — DESENVOLVIMENTO DA DOR
${body}
👉 Cortes rápidos a cada 2s. B-roll: documentos, gráficos vermelhos, cofre fechado.

[CTA 21-28s] — CHAMADA DIRETA
"Não espere a próxima cobrança chegar.
Chama a ${BRAND.account} no direct AGORA. A gente blinda seu CPF antes do bloqueio."
👉 Texto final: "👆 Link na bio · @dsv.solucao"

[ENCERRAMENTO 29-30s]
Logo dourada DSV pulsando sobre fundo navy.
═══════════════════════════════════════

🎵 Áudio sugerido: trilha tensa-para-vitoriosa (Curva do Medo).`;
}

/** Roteiro estruturado de 7 slides para Carrossel DSV. */
export function buildCarouselScript(post: Post): string {
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  const body = post.caption.replace(/\n+/g, " ").trim();

  return `🗂️ ROTEIRO CARROSSEL (7 SLIDES) — ${BRAND.account}
Paleta: Navy ${BRAND.navy} + Gold ${BRAND.gold}
Formato: 4:5 (1080x1350)

═══════════════════════════════════════
SLIDE 1 — HOOK (Capa) 🚨
Fundo: Navy escuro com vinheta. Título dourado grande:
"${headline}"
Subtítulo branco fino: "Arrasta para entender →"

SLIDE 2 — A DOR (Realidade)
"Você sabia que…"
Fato chocante sobre dívidas/score/Serasa.
Ícone: ⚠️ dourado. Texto branco no centro.

SLIDE 3 — O CUSTO REAL (Escalada)
"O que acontece se você não agir agora?"
Liste 3 consequências (juros, bloqueio, perda de oportunidades).
Cada item com bullet dourado.

SLIDE 4 — O MITO (Quebra de objeção)
"O que te disseram que NÃO funciona…"
Desmonte uma crença comum (ex: "esperar 5 anos").
Fundo dividido: lado errado em vermelho desbotado, lado certo em dourado.

SLIDE 5 — A SOLUÇÃO DSV
"Como a ${BRAND.account} resolve:"
3 passos numerados em círculos dourados.
Tom: autoridade + clareza.

SLIDE 6 — A PROVA (Social proof)
"Quem já passou por isso conosco diz:"
Depoimento curto entre aspas + nome (ex: "Maria, 38, Joinville").
Estrelas douradas ⭐⭐⭐⭐⭐ no rodapé.

SLIDE 7 — CTA FINAL 🎯
"Pronto pra limpar seu nome?"
Botão dourado grande: "👉 CHAMA NO DIRECT"
Logo DSV dourada centralizada. Tagline: "Liberdade Financeira de Verdade."
═══════════════════════════════════════

📝 CONTEÚDO BASE (use como referência):
${body}`;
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
