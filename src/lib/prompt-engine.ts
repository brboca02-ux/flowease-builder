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

function getAestheticKeywords(ctx: GenerationContext): string {
  return [
    "Documentary editorial photography",
    "captured on 35mm film",
    "Kodak Portra 400 aesthetic",
    "lived-in environment",
    "natural framing",
    "candid cinematic moment",
    "realistic dramatic lighting",
    "subtle human imperfections",
    "raw textures",
    "high-end magazine spread look",
    "not a render",
    "not stock photography"
  ].join(", ");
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

function detectDocumentaryTheme(post: Post, ctx: GenerationContext): string {
  const text = `${post.title ?? ""} ${post.caption}`.toLowerCase();
  const matched = ctx.keywords.find((k) => text.includes(k.toLowerCase()));
  if (matched) {
    return `Visual narrative representing the reality of "${matched}" within ${ctx.niche}.`;
  }
  return `A candid editorial frame relevant to ${ctx.niche} and the authority profile.`;
}

// ----------------- Image prompts -----------------

 export type ImagePromptMode = "default" | "fear" | "fear_curve" | "tweet" | "overlay" | "founder_native";

export function buildImagePrompt(
  post: Post,
  ctx: GenerationContext,
  mode: ImagePromptMode = "default",
): string {
  const theme = detectDocumentaryTheme(post, ctx);
  const headline = (post.title ?? post.caption.slice(0, 60)).replace(/["\n]/g, " ").trim();
  const palette = ctx.brand_palette;
  const brand = ctx.company_name;
  const aesthetic = getAestheticKeywords(ctx);
  const pillarMatch = ctx.editorial_pillars.find(p => post.caption.toLowerCase().includes(p.toLowerCase())) || "General";
  const personaVibe = ctx.persona ? `Resonating with a persona described as: ${ctx.persona}.` : "";

   if (mode === "tweet") {
     return [
       `Documentary-style photographic background of an authentic workspace related to ${ctx.niche}.`,
       `Lived-in environment, realistic light.`,
       `UI OVERLAY: A realistic social media post (Twitter/X style) floating naturally in the frame.`,
       `Profile handle "@${brand.toLowerCase().replace(/\s/g, '')}".`,
       `Aggressive Hook Content: "${headline}".`,
       `High resolution, editorial feel, cinematic depth.`,
       `Aspect ratio 4:5.`,
     ].join(" ");
   }
 
   if (mode === "overlay") {
     return [
       `RAW DOCUMENTARY EDITORIAL photography. Atmospheric professional environment reflecting ${ctx.niche}.`,
       `Lived-in private office, natural side lighting, realistic shadows, grain, human texture.`,
       `CENTRAL TYPOGRAPHY: "${headline}" in bold, minimal sans-serif, high-contrast.`,
       `Text should look integrated into the scene's mood.`,
       `Mood: success, authority, sophisticated but real lifestyle.`,
       `Aspect ratio 4:5.`,
     ].join(" ");
   }
 
   if (mode === "fear" || mode === "fear_curve") {
     return [
       `Tension-filled documentary frame. Lived-in gritty environment.`,
       `Visual narrative of pressure and authority within ${ctx.niche}.`,
       `Moody low-key lighting, naturalistic framing, subtle lens flare, realistic depth of field.`,
       `CONCEPT: "${headline}".`,
       `Aspect ratio 4:5. NO 3D, NO stock-photo smiles, NO artificial luxury renders.`,
     ].join(" ");
   }

   if (mode === "founder_native") {
     return [
       `RAW UNPOSED mobile phone snapshot from a busy founder's perspective for ${ctx.niche}.`,
       `High-speed operational reality: messy office desks, half-full coffee mugs, stacks of paper, background motion, real operational chaos.`,
       `Ugly natural indoor lighting, fluorescent glare, high digital noise, subtle motion blur, high JPEG compression artifacts.`,
       `Spontaneous, off-center framing, accidental-style composition, zero art direction, zero curation.`,
       `AUTHENTIC STARTUP VIBE: not a studio, not a render, just a real moment of intense work.`,
       `CONCEPT: "${headline}".`,
       `Aspect ratio 4:5. NO professional photography, NO clean minimalist aesthetics, NO luxury props, NO studio lighting.`,
     ].join(" ");
   }
 
    return [
      `MASTERPIECE DOCUMENTARY EDITORIAL for ${ctx.niche}.`,
      `STYLE: ${aesthetic}.`,
      personaVibe,
      `CONCEPT: "${headline}". Lived-in authentic environment, natural cinematic framing.`,
      `COLORS: Deep ${palette.primary} shadows with realistic highlights.`,
      `LIGHTING: Naturalistic dramatic light, volumetric dust, soft window rays.`,
      `TECHNICAL: 8k resolution, shot on Leica, authentic film grain, high-end editorial textures.`,
      `STRICT FORBIDDEN: NO 3D, NO stock photography, NO floating icons, NO clean corporate office, NO cliché luxury renders, NO artificial visuals.`,
      `Aspect ratio 4:5.`,
    ].join(" ");
}

export function buildTweetScript(post: Post, ctx: GenerationContext): string {
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  const tags = deriveAnchorTags(ctx).join(" ");
  
  return `🐦 TEMPLATE TWEET AGRESSIVO — ${ctx.company_name}

HOOK AGRESSIVO:
"${headline}"

MENSAGEM CURTA:
${post.caption.slice(0, 180)}...

CTA CONTEXTUAL:
${ctx.primary_cta}

HASHTAGS:
${tags}`;
}

export function buildOverlayScript(post: Post, ctx: GenerationContext): string {
  const headline = (post.title ?? "").trim() || post.caption.split("\n")[0].slice(0, 80);
  
  return `🖼️ TEMPLATE TEXTO SOBREPOSTO — ${ctx.company_name}

HEADLINE DE IMPACTO (CENTRAL):
"${headline.toUpperCase()}"

SUBTEXTO DE APOIO:
${ctx.core_offer}

VIBE VISUAL:
Documentary editorial frame, raw textures.`;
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
   const tags = deriveAnchorTags(ctx).join(" ");
   
   return `🗂️ ROTEIRO CARROSSEL AGRESSIVO (7 SLIDES) — ${ctx.company_name}
 Tom Sugerido: ${tone}
 Formato: 4:5 Documentary Aesthetic
 
 ═══════════════════════════════════════
 SLIDE 1 — HOOK AGRESSIVO (Capa)
 "${headline}"
 Visual: Documentary frame of a leader in focus.
 
 SLIDE 2 — A REALIDADE DURA
 Mensagem curta sobre a verdade do mercado para ${ctx.target_audience}.
 
 SLIDE 3 — TENSÃO DO CUSTO
 "O custo de não ter ${ctx.core_offer} é maior que o investimento."
 
 SLIDE 4 — QUEBRA DE OBJEÇÃO DIRETA
 "O mercado mente. A verdade é esta: ${ctx.niche} exige método."
 
 SLIDE 5 — O MÉTODO REAL
 "Como entregamos ${ctx.core_offer} sem promessas rasas."
 
 SLIDE 6 — PROVA DOCUMENTAL
 Visual: Candid close-up of real data or results.
 
 SLIDE 7 — CTA CONTEXTUAL
 "${ctx.primary_cta}"
 hashtags: ${tags}
 ═══════════════════════════════════════
 
 📝 CONTEÚDO BASE:
 ${body}`;
 }
