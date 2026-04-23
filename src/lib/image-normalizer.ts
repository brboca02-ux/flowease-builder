/**
 * Image normalizer — re-encoda imagens via canvas para garantir:
 *  - dimensões compatíveis com Instagram (1080px no maior lado, mínimo 320)
 *  - proporção correta para o tipo (feed=1:1, reels/story=9:16)
 *  - encoding JPEG limpo (descarta metadados estranhos / orientação EXIF)
 *  - tamanho final < 8MB
 *
 * Vídeos passam direto (re-encode no browser é inviável).
 */

import type { PostType } from "@/lib/media-validation";

export interface NormalizedFile {
  file: File;
  mime: string;
  width: number;
  height: number;
  sizeBytes: number;
  originalSize: number;
  reEncoded: boolean;
}

const TARGET_DIMENSIONS: Record<PostType, { w: number; h: number }> = {
  feed: { w: 1080, h: 1080 }, // 1:1
  reels: { w: 1080, h: 1920 }, // 9:16
  story: { w: 1080, h: 1920 }, // 9:16
  carousel: { w: 1080, h: 1080 }, // 1:1
};

const JPEG_QUALITY = 0.92;
const MAX_BYTES = 8 * 1024 * 1024;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Falha ao decodificar imagem (arquivo corrompido?)"));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Falha ao converter canvas em blob"));
      },
      mime,
      quality,
    );
  });
}

/**
 * Calcula dimensões finais respeitando proporção alvo via "cover crop".
 * Garante que a imagem cubra a área alvo sem distorção.
 */
function computeCoverCrop(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const srcAspect = srcW / srcH;
  const targetAspect = targetW / targetH;

  let sw = srcW;
  let sh = srcH;
  let sx = 0;
  let sy = 0;

  if (srcAspect > targetAspect) {
    // src é mais larga → corta laterais
    sw = Math.round(srcH * targetAspect);
    sx = Math.round((srcW - sw) / 2);
  } else if (srcAspect < targetAspect) {
    // src é mais alta → corta topo/baixo
    sh = Math.round(srcW / targetAspect);
    sy = Math.round((srcH - sh) / 2);
  }
  return { sx, sy, sw, sh };
}

export async function normalizeImage(file: File, postType: PostType): Promise<NormalizedFile> {
  const originalSize = file.size;
  const img = await loadImage(file);

  const target = TARGET_DIMENSIONS[postType];
  const { sx, sy, sw, sh } = computeCoverCrop(img.naturalWidth, img.naturalHeight, target.w, target.h);

  const canvas = document.createElement("canvas");
  canvas.width = target.w;
  canvas.height = target.h;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D não suportado neste navegador");

  // Fundo branco (evita PNGs com alfa virarem pretos no JPEG)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, target.w, target.h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, target.w, target.h);

  // Tenta JPEG com qualidade decrescente até caber em MAX_BYTES
  let quality = JPEG_QUALITY;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 4; attempt++) {
    blob = await canvasToBlob(canvas, "image/jpeg", quality);
    if (blob.size <= MAX_BYTES) break;
    quality -= 0.15;
    if (quality < 0.5) quality = 0.5;
  }
  if (!blob) throw new Error("Falha ao gerar JPEG normalizado");
  if (blob.size > MAX_BYTES) {
    throw new Error(
      `Imagem normalizada ainda excede 8MB (${(blob.size / 1024 / 1024).toFixed(1)}MB). Use uma imagem menor.`,
    );
  }

  const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
  const normalized = new File([blob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });

  return {
    file: normalized,
    mime: "image/jpeg",
    width: target.w,
    height: target.h,
    sizeBytes: blob.size,
    originalSize,
    reEncoded: true,
  };
}

/**
 * Calcula SHA-256 de um arquivo (hex). Usado para verificação pós-upload.
 */
export async function fileChecksum(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
