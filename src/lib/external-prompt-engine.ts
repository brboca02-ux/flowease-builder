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
   const aesthetic = ctx.aesthetic || 'Cinematic, premium, editorial photography, high-contrast lighting';
   
   if (isSocialNative) {
     return `Ultra-realistic 8k social media post screenshot. Authentic UI/UX design from a high-authority verified profile. Clean white background with subtle natural grain. Minimalist, premium typography. The central message must be exactly: "${headline}". Precise header with a professional avatar and blue verified badge. Bottom metrics bar: 1.247 likes · 89 comments. Sharp focus, zero artifacts, high-fidelity render, looking like a real post from an authority figure in ${ctx.objective}.`;
   }
   
   return `Masterpiece 8k documentary photography, editorial quality. Scene: ${aesthetic}. The environment feels lived-in and professional (not a studio). Deep shadows, high-contrast chiaroscuro lighting. Focus on raw material textures (marble, wood, leather) and realistic skin tones. Text overlay integrated with perfect legibility: "${headline}". Call to action: "${cta}". Shot on 35mm film, cinematic grain, extreme detail, representing a powerful brand identity for ${ctx.objective}.`;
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
