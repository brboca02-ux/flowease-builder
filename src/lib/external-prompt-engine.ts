import { sanitizePrompt } from "./prompt-sanitizer";

 export type ExternalTool = "nanobanana" | "chatgpt" | "midjourney" | "flux" | "other" | string;

interface PromptContext {
  objective: string;
  format: string;
  headline: string;
  cta: string;
   aesthetic?: string;
   isSimplified?: boolean;
   customToolName?: string;
  model: string;
  pain?: string;
}

 export function buildExternalPrompt(tool: string, ctx: PromptContext): string {
  const sanitizedHeadline = sanitizePrompt(ctx.headline, 200);
  const sanitizedCTA = sanitizePrompt(ctx.cta, 100);
  const isSocialNative = ctx.model.includes("native") || ctx.model.includes("tweet") || ctx.model.includes("whatsapp");
  
  if (ctx.isSimplified) {
    return `Create a social media image for ${ctx.objective}. Main text: "${sanitizedHeadline}". Style: ${ctx.aesthetic || 'Clean and professional'}.`;
  }

  switch (tool) {
    case "nanobanana":
      return buildNanoBananaPrompt(ctx, sanitizedHeadline, sanitizedCTA, isSocialNative);
    case "chatgpt":
      return buildChatGPTImagePrompt(ctx, sanitizedHeadline, sanitizedCTA, isSocialNative);
    case "midjourney":
      return buildMidjourneyPrompt(ctx, sanitizedHeadline, sanitizedCTA, isSocialNative);
    case "flux":
      return buildFluxPrompt(ctx, sanitizedHeadline, sanitizedCTA, isSocialNative);
     default: {
       const toolName = ctx.customToolName || tool || 'AI';
       return `Create a high-performance social media post for ${ctx.objective} using ${toolName}. Headline: "${sanitizedHeadline}". Style: ${ctx.aesthetic || 'Professional'}. Aspect ratio 4:5. Focus on readability and strategic impact.`;
     }
  }
}

function buildNanoBananaPrompt(ctx: PromptContext, headline: string, cta: string, isSocialNative: boolean): string {
  if (isSocialNative) {
    return `Authentic social media screenshot, high-fidelity UI design. A post by a tech founder. Faded white background, minimalist typography. The main text must say: "${headline}". Small metrics bar at bottom with subtle likes and comments. High-quality render, sharp text, no blur, social native aesthetic.`;
  }
  return `Cinematic documentary photography. ${ctx.aesthetic || 'Lived-in professional environment, dramatic window lighting'}. High-contrast composition. Text overlay in bold sans-serif font: "${headline}". Call to action at bottom: "${cta}". 8k resolution, raw textures, realistic skin tones, authentic atmosphere.`;
}

function buildChatGPTImagePrompt(ctx: PromptContext, headline: string, cta: string, isSocialNative: boolean): string {
  const base = `Create a social media image with a 4:5 aspect ratio. The design should look professional and modern.`;
  if (isSocialNative) {
    return `${base} It must look like a real, high-quality screenshot from a social platform like Twitter or Instagram. The central text content should be exactly: "${headline}". Minimalist layout, clean lines, authentic profile avatar, and verified badge.`;
  }
  return `${base} The scene features ${ctx.aesthetic || 'a sophisticated workspace with natural lighting'}. Include a clear, legible text overlay that reads: "${headline}". There should be a visible button or area for the CTA: "${cta}". Focus on composition and realistic lighting.`;
}

function buildMidjourneyPrompt(ctx: PromptContext, headline: string, cta: string, isSocialNative: boolean): string {
  const aspect = "--ar 4:5";
  if (isSocialNative) {
    return `High-fidelity UI screenshot, minimal social media post design, clean typography, text " ${headline} ", white background, authentic interface elements, sharp focus, technical precision ${aspect} --v 6.0`;
  }
  return `Documentary style photography, ${ctx.aesthetic || 'dramatic shadows, premium textures'}, high contrast, bold text overlay "${headline}", cinematic realism, depth of field ${aspect} --style raw --v 6.0`;
}

function buildFluxPrompt(ctx: PromptContext, headline: string, cta: string, isSocialNative: boolean): string {
  if (isSocialNative) {
    return `A sharp, clear digital render of a mobile social media post. Top-tier UI design. Pure white background. The text reads "${headline}". Small profile picture in the corner. Authentic engagement icons. Photorealistic screenshot quality, zero artifacts, perfect character rendering.`;
  }
  return `Ultra-realistic candid photo of a professional setting, ${ctx.aesthetic || 'natural light, high-end materials'}. Sharp focus on textures. Modern typography integrated into the scene or as a clean overlay: "${headline}". High-performance advertising style, commercial photography quality, 8k.`;
}
