/**
 * Profissional media validation for Instagram posts.
 * Validates MIME via magic bytes, size, dimensions, aspect ratio, video duration.
 */

import type { Database } from "@/integrations/supabase/types";

export type PostType = Database["public"]["Enums"]["post_type"];

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  meta: {
    mime: string;
    sizeBytes: number;
    width?: number;
    height?: number;
    duration?: number;
    aspect?: number;
  };
}

const MAGIC_BYTES: Array<{ mime: string; bytes: number[]; offset?: number }> = [
  { mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { mime: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mime: "video/mp4", bytes: [0x66, 0x74, 0x79, 0x70], offset: 4 }, // 'ftyp'
  { mime: "video/quicktime", bytes: [0x66, 0x74, 0x79, 0x70, 0x71, 0x74], offset: 4 }, // ftyp + qt
];

const ALLOWED_MIMES = ["image/jpeg", "image/png", "video/mp4", "video/quicktime"];

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

const MIN_IMAGE_DIM = 320;
const MIN_VIDEO_DIM = 600;

interface AspectRule {
  ratio: number;
  label: string;
}

const FEED_RATIOS: AspectRule[] = [
  { ratio: 1, label: "1:1 (quadrado)" },
  { ratio: 4 / 5, label: "4:5 (retrato)" },
  { ratio: 1.91, label: "1.91:1 (paisagem)" },
];
const VERTICAL_RATIOS: AspectRule[] = [{ ratio: 9 / 16, label: "9:16 (vertical)" }];

const DURATION_RULES: Record<PostType, { min: number; max: number }> = {
  feed: { min: 3, max: 60 },
  reels: { min: 3, max: 90 },
  story: { min: 1, max: 60 },
  carousel: { min: 3, max: 60 },
};

function aspectMatches(aspect: number, rules: AspectRule[]): AspectRule | null {
  for (const r of rules) {
    if (Math.abs(aspect - r.ratio) / r.ratio < 0.02) return r;
  }
  return null;
}

async function detectMimeFromMagic(file: File): Promise<string | null> {
  const slice = await file.slice(0, 16).arrayBuffer();
  const bytes = new Uint8Array(slice);
  for (const sig of MAGIC_BYTES) {
    const off = sig.offset ?? 0;
    if (off + sig.bytes.length > bytes.length) continue;
    let match = true;
    for (let i = 0; i < sig.bytes.length; i++) {
      if (bytes[off + i] !== sig.bytes[i]) {
        match = false;
        break;
      }
    }
    if (match) return sig.mime;
  }
  return null;
}

function readImageDims(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      URL.revokeObjectURL(url);
      resolve({ width: w, height: h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Falha ao ler dimensões da imagem"));
    };
    img.src = url;
  });
}

function readVideoMeta(
  file: File,
): Promise<{ width: number; height: number; duration: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      const w = video.videoWidth;
      const h = video.videoHeight;
      const d = video.duration;
      URL.revokeObjectURL(url);
      resolve({ width: w, height: h, duration: d });
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Falha ao ler metadados do vídeo"));
    };
    video.src = url;
  });
}

export async function validateMedia(file: File, postType: PostType): Promise<ValidationResult> {
  const errors: string[] = [];
  const declared = file.type;
  const magic = await detectMimeFromMagic(file);

  let mime = magic ?? declared;

  if (!ALLOWED_MIMES.includes(mime)) {
    errors.push(
      `Tipo de arquivo "${declared || "desconhecido"}" não suportado. Use JPG, PNG, MP4 ou MOV.`,
    );
  }

  if (declared && magic && declared !== magic && !(declared === "video/mp4" && magic === "video/quicktime")) {
    errors.push(
      `Extensão (${declared}) não bate com o conteúdo real (${magic}). Verifique o arquivo.`,
    );
  }

  const isImage = mime.startsWith("image/");
  const isVideo = mime.startsWith("video/");

  if (isImage && file.size > MAX_IMAGE_BYTES) {
    errors.push(`Imagem ${(file.size / 1024 / 1024).toFixed(1)}MB excede o limite de 8MB.`);
  }
  if (isVideo && file.size > MAX_VIDEO_BYTES) {
    errors.push(`Vídeo ${(file.size / 1024 / 1024).toFixed(1)}MB excede o limite de 100MB.`);
  }

  let width: number | undefined;
  let height: number | undefined;
  let duration: number | undefined;
  let aspect: number | undefined;

  try {
    if (isImage) {
      const dims = await readImageDims(file);
      width = dims.width;
      height = dims.height;
    } else if (isVideo) {
      const meta = await readVideoMeta(file);
      width = meta.width;
      height = meta.height;
      duration = meta.duration;
    }
  } catch (e) {
    errors.push((e as Error).message);
  }

  if (width && height) {
    aspect = width / height;
    const minDim = isImage ? MIN_IMAGE_DIM : MIN_VIDEO_DIM;
    if (width < minDim || height < minDim) {
      errors.push(
        `Resolução ${width}x${height} abaixo do mínimo (${minDim}x${minDim}).`,
      );
    }

    const rules =
      postType === "feed" ? FEED_RATIOS : VERTICAL_RATIOS;
    const matched = aspectMatches(aspect, rules);
    if (!matched) {
      const expected = rules.map((r) => r.label).join(" ou ");
      errors.push(
        `Proporção ${aspect.toFixed(2)}:1 não compatível com ${postType}. Esperado: ${expected}.`,
      );
    }
  }

  if (isVideo && duration !== undefined) {
    const rule = DURATION_RULES[postType];
    if (duration < rule.min || duration > rule.max) {
      errors.push(
        `Duração ${duration.toFixed(1)}s fora do permitido para ${postType} (${rule.min}-${rule.max}s).`,
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    meta: { mime, sizeBytes: file.size, width, height, duration, aspect },
  };
}
