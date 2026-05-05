/**
 * Prompt Engine — neutro, multi-nicho.
 *
 * Substitui o antigo `dsv-prompts.ts`. Toda saída agora deriva do
 * `GenerationContext` do perfil confirmado pelo usuário. Nenhuma marca,
 * paleta, hashtag ou tema fixo de qualquer cliente específico vaza para cá.
 */
import type { Post } from "@/lib/agenda-api";
import type { GenerationContext } from "@/lib/generation-context";

// ----------------- Hashtags -----------------

const NON_ALNUM = /[^A-Za-z0-9À-ÿ]+/g;

function toHashtag(raw: string): string {
  const cleaned = raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(NON_ALNUM, " ")
    .trim()
    .split(/\s+/)
    .map((w, i) => (i === 0 ? w.toLowerCase() : w[0]?.toUpperCase() + w.slice(1).toLowerCase()))
    .join("");
  if (!cleaned) return "";
  return `#${cleaned}`;
}

/** Tags-âncora derivadas do contexto do perfil — nunca fixas. */
export function deriveAnchorTags(ctx: GenerationContext): string[] {
  const out = new Set<string>();
  const candidates = [ctx.company_name, ctx.niche, ctx.core_offer, ...ctx.keywords].filter(Boolean);
  for (const c of candidates) {
    const tag = toHashtag(c);
    if (tag.length > 1 && tag.length <= 30) out.add(tag);
  }
  return Array.from(out).slice(0, 5);
}

/**
 * Enriquece hashtags injetando âncoras DERIVADAS DO PERFIL e tags contextuais
 * baseadas em palavras-chave reais do nicho do usuário.
 */
export function enrichHashtags(
  current: string[],
  caption: string,
  title: string | null | undefined,
  ctx: GenerationContext,
): { final: string[]; added: string[] } {
  const text = `${title ?? ""} ${caption}`.toLowerCase();
  const lowercaseSet = new Set(current.map((t) => t.toLowerCase()));
  const added: string[] = [];

  function maybeAdd(tag: string) {
    const t = tag.startsWith("#") ? tag : `#${tag}`;
    if (t.length > 1 && !lowercaseSet.has(t.toLowerCase())) {
      lowercaseSet.add(t.toLowerCase());
      added.push(t);
    }
  }

  // Âncoras do perfil
  for (const tag of deriveAnchorTags(ctx)) maybeAdd(tag);

  // Tags contextuais: palavras-chave do nicho que aparecem no texto
  for (const kw of ctx.keywords) {
    if (text.includes(kw.toLowerCase())) maybeAdd(toHashtag(kw));
  }

  const final = [...current, ...added];
  return { final, added };
}

// ----------------- Tema visual -----------------

function detectTheme(post: Post, ctx: GenerationContext): string {
  const text = `${post.title ?? ""} ${post.caption}`.toLowerCase();
  const matched = ctx.keywords.find((k) => text.includes(k.toLowerCase()));
  const aesthetic = ctx.visual_aesthetic ? `, following a ${ctx.visual_aesthetic} aesthetic` : "";
  
  if (matched) {
    return `High-impact composition featuring a symbolic representation of "${matched}"${aesthetic}, focused on ${ctx.niche}`;
  }
  return `Premium high-impact composition related to ${ctx.niche}${aesthetic}`;
}

function getAestheticKeywords(ctx: GenerationContext): string {
  const base = ctx.visual_aesthetic.toLowerCase();
  
  // If aesthetic is clearly "Bright" or "Clean", avoid dark forcing
  const isBright = base.includes("clean") || base.includes("bright") || base.includes("clear") || base.includes("white") || base.includes("minimalista") || base.includes("clean");
  const isDark = base.includes("dark") || base.includes("black") || base.includes("night") || base.includes("luxury") || base.includes("premium");

  if (isBright && !isDark) {
    return "Minimalist clean editorial, bright high-key lighting, airy atmosphere, massive negative space, sophisticated monochromatic palette, gallery lighting, matte textures, 8k resolution.";
  }

  if (base.includes("luxury") || base.includes("premium") || base.includes("alto padrão")) {
    return "Dramatic high-contrast, premium materials, brushed gold veins, volumetric shadows, cinematic chiaroscuro, luxury studio lighting, 8k textures.";
  }
  if (base.includes("bold") || base.includes("impacto") || base.includes("autoridade")) {
    return "Extreme contrast, deep shadows, sharp metallic highlights, intense directional light, bold silhouettes, aggressive textures, raw authority.";
  }
  if (base.includes("tech") || base.includes("ia") || base.includes("digital")) {
    return "Hyper-tech aesthetic, subtle glowing accents, glass reflections, high-tech textures, futuristic professional atmosphere.";
  }
  return "Professional editorial photography, balanced cinematic lighting, 8k resolution, hyper-realistic textures.";
}

 function scriptTone(category: string | null | undefined, ctx: GenerationContext, text: string = ""): string {
  const base = ctx.communication_tone;
   const content = text.toLowerCase();
   
   // Strategic pillars detection
   if (content.includes("mentalidade") || content.includes("mindset")) return "Provocativa, disruptiva e inspiradora";
   if (content.includes("polêmica") || content.includes("verdade")) return "Direta, assertiva e sem filtros";
   if (content.includes("negócios") || content.includes("empresário")) return "Séria, focada em resultados e autoridade";
   if (content.includes("estilo de vida") || content.includes("lifestyle")) return "Aspiracional, sofisticada e premium";
 
  switch (category) {
    case "sales":
      return `${base}, com leve urgência e clareza no benefício`;
    case "inspirational":
      return `${base}, calorosa e empática`;
    case "engagement":
      return `${base}, conversacional e curiosa`;
    case "educational":
    default:
      return `${base}, didática e com autoridade`;
  }
}

// ----------------- Image prompts -----------------

 export type ImagePromptMode = "default" | "fear" | "fear_curve" | "tweet" | "overlay";

export function buildImagePrompt(
  post: Post,
  ctx: GenerationContext,
  mode: ImagePromptMode = "default",
): string {
  const theme = detectTheme(post, ctx);
  const headline = (post.title ?? post.caption.slice(0, 60)).replace(/["\n]/g, " ").trim();
  const palette = ctx.brand_palette;
  const brand = ctx.company_name;
  const aesthetic = getAestheticKeywords(ctx);
  const pillarMatch = ctx.editorial_pillars.find(p => post.caption.toLowerCase().includes(p.toLowerCase())) || "General";
  const personaVibe = ctx.persona ? `Resonating with a persona described as: ${ctx.persona}.` : "";

   if (mode === "tweet") {
     return [
       `Minimalist UI mockup of a social media post (Twitter/X style).`,
       `Flat design, clean layout, pure white or very light gray background (#FAFAFA).`,
       `Circular profile picture placeholder at the top left.`,
       `Display name "${brand}" and handle "@${brand.toLowerCase().replace(/\s/g, '')}" next to it in black sans-serif font.`,
       `Main content: "${headline}" in clean, bold, black sans-serif typography, centered vertically.`,
       `Minimalist interaction icons (heart, bubble, arrows) at the bottom.`,
       `High resolution, professional graphic design aesthetic, no photographic elements, just UI.`,
       `Aspect ratio 4:5 (Instagram feed).`,
     ].join(" ");
   }
 
   if (mode === "overlay") {
     return [
       `High-impact visual for social media.`,
       `Background: ${aesthetic}.`,
       `Atmospheric setting: professional environment reflecting ${ctx.niche} and ${pillarMatch} pillar.`,
       personaVibe,
       `Cinematic lighting, deep shadows, premium quality.`,
       `Central focus: text overlay of "${headline}" in bold white sans-serif font.`,
       `Text should have a subtle drop shadow or be on a slightly darkened area for perfect readability.`,
       `Mood: success, authority, sophisticated lifestyle.`,
       `Visual context related to ${ctx.niche}: ${theme}.`,
       `Aspect ratio 4:5 (Instagram feed).`,
     ].join(" ");
   }
 
   if (mode === "fear" || mode === "fear_curve") {
     const isCurve = mode === "fear_curve";
     return [
       `Dramatic high-impact composition.`,
       personaVibe,
       isCurve
          ? `Cinematic split composition: tension-filled dark side transitioning to a powerful resolved bright side.`
          : `Dramatic visual with extreme tension and authority.`,
       `Textures: ${aesthetic}.`,
       `Colors: emphasizing ${palette.primary} and ${palette.accent}.`,
       `Visual metaphor relevant to ${ctx.niche}: ${theme}.`,
       `Moody lighting, sharp focus, authoritative and impactful.`,
       `Clear space for overlay text.`,
       `Mood: "${headline}".`,
       `Aspect ratio 4:5. No logos, no text, no human faces unless silhouette.`,
     ].join(" ");
   }
 
    const base = ctx.visual_aesthetic.toLowerCase();
    const isBright = base.includes("clean") || base.includes("bright") || base.includes("clear") || base.includes("white");

    return [
      `ULTRA HIGH-IMPACT EDITORIAL for ${ctx.niche}.`,
      `AESTHETIC: ${aesthetic}.`,
      personaVibe,
      `THEME: ${theme}. CONCEPT: "${headline}".`,
      isBright 
        ? `COLORS: Sophisticated ${palette.primary} accents in a predominantly light and bright composition.`
        : `COLORS: Deep ${palette.primary} shadows with aggressive ${palette.accent} highlights.`,
      isBright
        ? `LIGHTING: Soft diffused gallery light, high-key atmosphere, elegant clarity.`
        : `LIGHTING: Cinematic Chiaroscuro, volumetric light, dramatic mood.`,
      `TECHNICAL: 8k resolution, Phase One quality, hyper-realistic textures.`,
      `COMPOSITION: Bold minimalist subject, wide negative space for headline overlay.`,
      `STRICT RULES: NO text, NO logos, NO stock-photo feel, NO friendly faces. PURE VISUAL POWER.`,
      `Aspect ratio 4:5.`,
    ].join(" ");
}

// ----------------- Roteiros -----------------

export function buildHeygenScript(post: Post, ctx: GenerationContext): string {
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  const tone = scriptTone(post.content_category, ctx, post.caption);
  const firstParagraph =
    post.caption.split("\n").find((l) => l.trim().length > 20)?.trim() ?? post.caption.slice(0, 200);

  return `🎬 ROTEIRO HEYGEN — ${ctx.company_name}
Duração: 25-30 segundos
Tom de voz: ${tone}
Avatar: Profissional, fundo neutro coerente com a paleta da marca.
Legendas: cor de destaque ${ctx.brand_palette.accent}, fonte sans-serif bold.

═══════════════════════════════════════
[HOOK — 0-3s] (olhar direto na câmera)
"${headline}"

[VALOR — 4-20s] (gestos suaves, expressão segura)
${firstParagraph}

[CTA — 21-28s] (sorriso leve + close in)
"${ctx.primary_cta}"

[ENCERRAMENTO VISUAL — 28-30s]
Assinatura visual ${ctx.company_name} — ${ctx.niche}.
═══════════════════════════════════════`;
}

export function buildReelsScript(post: Post, ctx: GenerationContext): string {
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  const body =
    post.caption.split("\n").find((l) => l.trim().length > 20)?.trim() ?? post.caption.slice(0, 200);

  return `🎬 ROTEIRO REELS — ${ctx.company_name}
Duração: 15-30s · Vertical 9:16 · Legendas em ${ctx.brand_palette.accent}

═══════════════════════════════════════
[HOOK 0-3s] — TEXTO NA TELA + VOZ FIRME
"${headline}"
👉 Frame: rosto sério em close, paleta da marca em destaque.

[BODY 4-20s] — DESENVOLVIMENTO
${body}
👉 Cortes rápidos a cada 2s. B-roll coerente com ${ctx.niche}.

[CTA 21-28s] — CHAMADA DIRETA
"${ctx.primary_cta}"

[ENCERRAMENTO 29-30s]
Assinatura visual ${ctx.company_name}.
═══════════════════════════════════════`;
}

export function buildCarouselScript(post: Post, ctx: GenerationContext): string {
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  const body = post.caption.replace(/\n+/g, " ").trim();
  const tone = scriptTone(post.content_category, ctx, post.caption);
  
  // Define theme based on content pillars
  let theme = "Educativo e Informativo";
  if (body.toLowerCase().includes("mentalidade")) theme = "Mentalidade e Mindset";
  if (body.toLowerCase().includes("venda") || body.toLowerCase().includes("oferta")) theme = "Venda Direta e Oferta";
  if (body.toLowerCase().includes("negócios") || body.toLowerCase().includes("empresário")) theme = "Negócios e Estratégia";

  return `🗂️ ROTEIRO CARROSSEL (7 SLIDES) — ${ctx.company_name}
Tema Estratégico: ${theme}
Tom Sugerido: ${tone}
Paleta: ${ctx.brand_palette.primary} + ${ctx.brand_palette.accent}
Formato: 4:5 (1080x1350)

═══════════════════════════════════════
SLIDE 1 — HOOK (Capa)
"${headline}"
Subtítulo: "Arrasta para entender →"

SLIDE 2 — A REALIDADE
Fato relevante para ${ctx.target_audience} no contexto de ${ctx.niche}.

SLIDE 3 — O CUSTO DE NÃO AGIR
3 consequências práticas de adiar ${ctx.core_offer}.

SLIDE 4 — QUEBRA DE OBJEÇÃO
Desmonte uma crença comum sobre ${ctx.niche}.

SLIDE 5 — A SOLUÇÃO
Como ${ctx.company_name} resolve em 3 passos: ${ctx.core_offer}.
Tom: ${ctx.communication_tone}.

SLIDE 6 — A PROVA
Depoimento curto ou número que valide o método.

SLIDE 7 — CTA FINAL
"${ctx.primary_cta}"
Assinatura ${ctx.company_name}.
═══════════════════════════════════════

📝 CONTEÚDO BASE:
${body}`;
}
