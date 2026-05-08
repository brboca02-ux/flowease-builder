/**
 * Normalização compartilhada de URL de imagem dos slots criativos.
 *
 * Usado pelo Resultado Final (AceleraIAPanel passo 5), pelo CreativeCard
 * (modo avançado) e pelo CreativePreviewModal. Mantém a regra única para
 * descobrir a imagem real, independente de qual campo o backend preencher.
 */
export function resolveImageUrl(item: any): string | null {
  if (!item) return null;
  const candidates: Array<unknown> = [
    item.imageUrl,
    item.image_url,
    item.media_url,
    item.mediaUrl,
    item.resultContent?.imageUrl,
    item.resultContent?.image_url,
    item.resultContent?.media_url,
    item.result_content?.imageUrl,
    item.result_content?.image_url,
    item.result_content?.media_url,
    item.result?.imageUrl,
    item.result?.image_url,
    item.result?.media_url,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0) return c;
  }
  return null;
}

export function isImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const cleanUrl = url.split("?")[0].toLowerCase();
  return (
    /\.(png|jpe?g|webp|gif|avif)$/i.test(cleanUrl) ||
    url.includes("acelera-creatives") ||
    url.startsWith("data:image/") ||
    /\/storage\/v1\/object\/(public|sign)\//.test(url)
  );
}