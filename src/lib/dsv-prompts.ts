/**
 * @deprecated Use `@/lib/prompt-engine` com `GenerationContext` real.
 *
 * Shim de compatibilidade: as assinaturas antigas (sem ctx) continuam
 * funcionando, mas agora usam contexto NEUTRO. Toda contaminação DSV
 * (BRAND fixo, navy/gold, hashtags Serasa) foi removida. Consumidores
 * que querem personalização real devem migrar para `prompt-engine.ts`
 * passando o contexto vindo de `useGenerationContext()`.
 */
import type { Post } from "@/lib/agenda-api";
import { buildGenerationContext, type GenerationContext } from "@/lib/generation-context";
import {
  buildImagePrompt as _buildImagePrompt,
  buildHeygenScript as _buildHeygenScript,
  buildReelsScript as _buildReelsScript,
  buildCarouselScript as _buildCarouselScript,
  enrichHashtags as _enrichHashtags,
  type ImagePromptMode,
} from "@/lib/prompt-engine";

const NEUTRAL_CTX: GenerationContext = buildGenerationContext(null);

export type { ImagePromptMode };

export function buildImagePrompt(post: Post, mode: ImagePromptMode = "default", ctx?: GenerationContext) {
  return _buildImagePrompt(post, ctx ?? NEUTRAL_CTX, mode);
}
export function buildHeygenScript(post: Post, ctx?: GenerationContext) {
  return _buildHeygenScript(post, ctx ?? NEUTRAL_CTX);
}
export function buildReelsScript(post: Post, ctx?: GenerationContext) {
  return _buildReelsScript(post, ctx ?? NEUTRAL_CTX);
}
export function buildCarouselScript(post: Post, ctx?: GenerationContext) {
  return _buildCarouselScript(post, ctx ?? NEUTRAL_CTX);
}
export function enrichHashtags(
  current: string[],
  caption: string,
  title?: string | null,
  ctx?: GenerationContext,
) {
  return _enrichHashtags(current, caption, title ?? null, ctx ?? NEUTRAL_CTX);
}

/** @deprecated não usar — sempre derivar do perfil. */
export const DSV_ANCHOR_TAGS: readonly string[] = [];
