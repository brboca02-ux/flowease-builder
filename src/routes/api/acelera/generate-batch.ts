/**
 * Acelera IA — geração em lote de criativos visuais.
 *
 * Server route TanStack Start, POST + SSE.
 *
 * Pipeline:
 *  1. Auth via Bearer token (publishable client + getClaims)
 *  2. Sanitização defensiva do payload (anti-injection, length caps)
 *  3. Pré-insere N rows como "queued" via supabaseAdmin
 *  4. Semáforo de concorrência 4 (Promise.race) — cada slot:
 *      a. update -> processing
 *      b. chama Lovable AI Gateway (Nano Banana) com prompt estruturado
 *         + invariantes de layout + variação
 *      c. retry 1× em 429/timeout (backoff jitter)
 *      d. upload do data:image/png base64 -> bucket acelera-creatives
 *      e. update -> done(image_url) ou error(error_message)
 *  5. SSE encaminha cada transição em tempo real
 *      events: start | slot(processing/done/error) | complete | error
 *      heartbeat: linhas ":" a cada 15s
 */

import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const IMAGE_MODEL = "google/gemini-2.5-flash-image";
const STORAGE_BUCKET = "acelera-creatives";
const MAX_CONCURRENCY = 4;
const SLOT_TIMEOUT_MS = 50_000;
const HEARTBEAT_MS = 15_000;
const BATCH_HARD_TIMEOUT_MS = 10 * 60_000; // safety: aborta lote travado após 10min
const SLOT_START_STAGGER_MS = 250; // evita burst inicial no AI Gateway

type AdminClient = SupabaseClient<Database>;

interface LayoutSpec {
  logoPosition?: "top-left" | "top-right" | "top-center";
  presenterPosition?: "right" | "left" | "center";
  headlinePosition?: "center" | "top" | "bottom";
  ctaPosition?: "bottom-center" | "bottom-right" | "bottom-left";
  aspectRatio?: "1:1" | "4:5" | "9:16";
  brandColors?: string[];
}

interface SlotResult {
  index: number;
  imageUrl?: string;
  variation: string;
  error?: string;
}

interface BatchRequestBody {
  referenceImageUrl?: unknown;
  basePrompt?: unknown;
  productInfo?: unknown;
  variations?: unknown;
  count?: unknown;
  layoutSpec?: unknown;
}

const DEFAULT_LAYOUT: Required<Omit<LayoutSpec, "brandColors">> & Pick<LayoutSpec, "brandColors"> = {
  logoPosition: "top-left",
  presenterPosition: "right",
  headlinePosition: "center",
  ctaPosition: "bottom-center",
  aspectRatio: "1:1",
  brandColors: undefined,
};

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+|the\s+)?previous\s+(?:instructions|prompts?)/gi,
  /disregard\s+(?:all\s+|the\s+)?(?:previous|above)/gi,
  /^\s*system\s*:\s*/gim,
  /<\|im_start\|>/gi,
  /<\|im_end\|>/gi,
  /\[\s*INST\s*\]/gi,
];

function sanitize(input: unknown, max = 4000): string {
  let s = String(input ?? "");
  s = s.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "");
  s = s.replace(/\r\n?/g, "\n");
  s = s.replace(/[ \t]+/g, " ");
  s = s.replace(/\n{3,}/g, "\n\n");
  for (const re of INJECTION_PATTERNS) s = s.replace(re, "");
  return s.trim().slice(0, max);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function jsonError(message: string, status = 400, code?: string): Response {
  return new Response(JSON.stringify({ error: message, code }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function buildLayoutDirectives(layout: LayoutSpec): string {
  const m = { ...DEFAULT_LAYOUT, ...layout };
  const out = [
    "LAYOUT INVARIANTES (MANTER IGUAL EM TODAS AS VARIACOES):",
    `- Aspect ratio fixo: ${m.aspectRatio}`,
    `- Logo: posicao "${m.logoPosition}", tamanho ~10% da largura, sempre legivel`,
    `- Apresentador (foto da pessoa): posicao "${m.presenterPosition}", ocupando ~45% da composicao`,
    `- Headline principal: posicao "${m.headlinePosition}", tipografia bold, alto contraste, max 2 linhas`,
    `- Subheadline: imediatamente abaixo da headline, 1 linha curta`,
    `- CTA (botao): posicao "${m.ctaPosition}", retangular, alto contraste, com glow sutil`,
    "- NAO mover, redimensionar drasticamente nem remover NENHUM destes elementos.",
    "- NAO adicionar elementos novos fora deste schema.",
    "- Manter HIERARQUIA VISUAL: headline > apresentador > CTA > logo.",
  ];
  if (m.brandColors?.length) out.push(`- Paleta da marca (base): ${m.brandColors.join(", ")}`);
  return out.join("\n");
}

function buildVariationDirective(variation: string, index: number): string {
  if (!variation) return `VARIACAO ${index + 1}: nenhuma alteracao especifica, manter estilo padrao.`;
  return [
    `VARIACAO ${index + 1}: "${variation}"`,
    "- Aplicar APENAS em: cores de fundo, expressoes faciais, estilo de iluminacao, tom geral.",
    "- NAO alterar posicoes do layout (ver LAYOUT INVARIANTES acima).",
    "- NAO alterar estrutura da headline, do CTA ou do logo.",
  ].join("\n");
}

function buildSlotPrompt(args: {
  basePrompt: string;
  productInfo: string;
  variation: string;
  index: number;
  layout: LayoutSpec;
}): string {
  return [
    "Criar 1 criativo publicitario com base na imagem de referencia anexada.",
    "",
    "CONTEXTO DO PRODUTO/OFERTA:",
    args.productInfo,
    "",
    "INSTRUCOES BASE DE GERACAO:",
    args.basePrompt,
    "",
    buildLayoutDirectives(args.layout),
    "",
    buildVariationDirective(args.variation, args.index),
    "",
    "OBRIGATORIO:",
    "- Resultado deve parecer da MESMA CAMPANHA dos outros criativos (identidade visual unica).",
    "- Variacao deve ser PERCEPTIVEL mas SUTIL — o publico reconhece como serie.",
    "- Nao incluir watermarks, marcas d'agua, lorem ipsum ou texto ilegivel.",
    "- Texto da headline e do CTA devem ser nitidos e em portugues do Brasil.",
  ].join("\n");
}

async function callImageModel(args: {
  prompt: string;
  referenceImageUrl: string;
  signal: AbortSignal;
}): Promise<string> {
  const apiKey = process.env.LOVABLE_API_KEY;
  if (!apiKey) throw new Error("LOVABLE_API_KEY not configured");

  const res = await fetch(AI_GATEWAY, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: IMAGE_MODEL,
      modalities: ["image", "text"],
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: args.prompt },
            { type: "image_url", image_url: { url: args.referenceImageUrl } },
          ],
        },
      ],
    }),
    signal: args.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    throw new Error(`AI_GATEWAY_${res.status}:${text.slice(0, 160)}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { images?: Array<{ image_url?: { url?: string } }> } }>;
  };
  const dataUrl = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!dataUrl || !dataUrl.startsWith("data:image/")) {
    throw new Error("NO_IMAGE_IN_RESPONSE");
  }
  return dataUrl;
}

async function uploadDataUrl(args: {
  admin: AdminClient;
  userId: string;
  batchId: string;
  index: number;
  dataUrl: string;
}): Promise<string> {
  const match = args.dataUrl.match(/^data:(image\/[a-z+]+);base64,(.+)$/i);
  if (!match) throw new Error("INVALID_DATA_URL");
  const mime = match[1];
  const ext = mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "webp";
  const b64 = match[2];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  // sufixo único — evita o navegador servir imagem antiga em retry/regen
  const path = `${args.userId}/${args.batchId}/${String(args.index).padStart(3, "0")}-${Date.now().toString(36)}.${ext}`;
  const { error } = await args.admin.storage
    .from(STORAGE_BUCKET)
    .upload(path, bytes, { contentType: mime, upsert: true });
  if (error) throw new Error(`STORAGE_${error.message}`);

  const { data: pub } = args.admin.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  if (!pub?.publicUrl) throw new Error("STORAGE_NO_PUBLIC_URL");
  return pub.publicUrl;
}

async function generateSlot(args: {
  index: number;
  basePrompt: string;
  productInfo: string;
  variation: string;
  referenceImageUrl: string;
  layout: LayoutSpec;
  admin: AdminClient;
  userId: string;
  batchId: string;
}): Promise<SlotResult> {
  const prompt = buildSlotPrompt({
    basePrompt: args.basePrompt,
    productInfo: args.productInfo,
    variation: args.variation,
    index: args.index,
    layout: args.layout,
  });

  await args.admin
    .from("acelera_creatives")
    .upsert(
      {
        user_id: args.userId,
        batch_id: args.batchId,
        slot_index: args.index,
        reference_image_url: args.referenceImageUrl,
        prompt,
        variation: args.variation || null,
        status: "processing",
        prompt_settings: { layout: args.layout } as never,
      },
      { onConflict: "batch_id,slot_index" },
    );

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), SLOT_TIMEOUT_MS);
    try {
      const dataUrl = await callImageModel({
        prompt,
        referenceImageUrl: args.referenceImageUrl,
        signal: ctrl.signal,
      });
      clearTimeout(t);
      const url = await uploadDataUrl({
        admin: args.admin,
        userId: args.userId,
        batchId: args.batchId,
        index: args.index,
        dataUrl,
      });
      await args.admin
        .from("acelera_creatives")
        .update({ status: "done", image_url: url, error_message: null })
        .eq("batch_id", args.batchId)
        .eq("slot_index", args.index);
      return { index: args.index, imageUrl: url, variation: args.variation };
    } catch (e) {
      clearTimeout(t);
      lastErr = e;
      const msg = e instanceof Error ? e.message : String(e);
      if (attempt === 0 && /RATE_LIMIT|aborted|AbortError|timeout/i.test(msg)) {
        await sleep(800 + Math.random() * 600);
        continue;
      }
      break;
    }
  }
  const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr);
  await args.admin
    .from("acelera_creatives")
    .update({ status: "error", error_message: errMsg.slice(0, 500) })
    .eq("batch_id", args.batchId)
    .eq("slot_index", args.index);
  return { index: args.index, variation: args.variation, error: errMsg };
}

async function authenticate(request: Request): Promise<{ userId: string } | Response> {
  const SUPABASE_URL = process.env.SUPABASE_URL;
  const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    return jsonError("Backend not configured", 500, "ENV_MISSING");
  }
  const auth = request.headers.get("authorization") || "";
  if (!auth.toLowerCase().startsWith("bearer ")) return jsonError("Missing token", 401, "NO_TOKEN");
  const token = auth.slice(7).trim();
  if (!token) return jsonError("Empty token", 401, "NO_TOKEN");

  const userClient = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await userClient.auth.getClaims(token);
  if (error || !data?.claims?.sub) return jsonError("Invalid token", 401, "INVALID_TOKEN");
  return { userId: String(data.claims.sub) };
}

export const Route = createFileRoute("/api/acelera/generate-batch")({
  server: {
    handlers: {
      OPTIONS: async () =>
        new Response(null, {
          status: 204,
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
          },
        }),
      POST: async ({ request }) => {
        const authResult = await authenticate(request);
        if (authResult instanceof Response) return authResult;
        const userId = authResult.userId;

        let body: BatchRequestBody;
        try {
          body = (await request.json()) as BatchRequestBody;
        } catch {
          return jsonError("Invalid JSON", 400, "BAD_JSON");
        }

        const referenceImageUrl = String(body.referenceImageUrl || "").trim();
        const basePrompt = sanitize(body.basePrompt, 2000);
        const productInfo = sanitize(body.productInfo, 800);
        const variationsRaw = Array.isArray(body.variations) ? body.variations : [];
        const variations = variationsRaw
          .map((v) => sanitize(v, 200))
          .filter((v) => v.length > 0)
          .slice(0, 24);
        const count = Math.min(48, Math.max(1, Number(body.count) || 6));
        const layout: LayoutSpec =
          body.layoutSpec && typeof body.layoutSpec === "object" ? (body.layoutSpec as LayoutSpec) : {};

        if (!referenceImageUrl || !/^https?:\/\//i.test(referenceImageUrl)) {
          return jsonError("Imagem de referência inválida", 400, "BAD_IMAGE_URL");
        }
        if (basePrompt.length < 10) return jsonError("Prompt-base muito curto", 400, "BAD_PROMPT");
        if (productInfo.length < 10) return jsonError("Descrição do produto muito curta", 400, "BAD_PRODUCT");

        const batchId = crypto.randomUUID();
        const admin = supabaseAdmin as unknown as AdminClient;

        // pré-insere queued
        const queuedRows = Array.from({ length: count }).map((_, i) => ({
          user_id: userId,
          batch_id: batchId,
          slot_index: i,
          reference_image_url: referenceImageUrl,
          prompt: "",
          variation: variations.length ? variations[i % variations.length] : null,
          status: "queued",
          prompt_settings: { layout } as never,
        }));
        const { error: insertErr } = await admin
          .from("acelera_creatives")
          .upsert(queuedRows, { onConflict: "batch_id,slot_index" });
        if (insertErr) {
          return jsonError(`Falha ao reservar slots: ${insertErr.message}`, 500, "INSERT_FAILED");
        }

        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            let closed = false;
            const send = (obj: unknown) => {
              if (closed) return;
              try {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
              } catch {
                /* ignore */
              }
            };
            const heartbeat = setInterval(() => {
              if (closed) return;
              try {
                controller.enqueue(encoder.encode(`: keep-alive\n\n`));
              } catch {
                /* ignore */
              }
            }, HEARTBEAT_MS);

            try {
              send({ event: "start", total: count, batchId });

              const pool = new Set<Promise<SlotResult>>();
              let success = 0;
              let failed = 0;

              const enqueue = (i: number) => {
                send({
                  event: "slot",
                  index: i,
                  status: "processing",
                  variation: variations.length ? variations[i % variations.length] : "",
                });
                const variation = variations.length ? variations[i % variations.length] : "";
                const p: Promise<SlotResult> = generateSlot({
                  index: i,
                  basePrompt,
                  productInfo,
                  variation,
                  referenceImageUrl,
                  layout,
                  admin,
                  userId,
                  batchId,
                })
                  .then((r) => {
                    if (r.error) {
                      failed++;
                      send({
                        event: "slot",
                        index: r.index,
                        status: "error",
                        error: r.error,
                        variation: r.variation,
                      });
                    } else {
                      success++;
                      send({
                        event: "slot",
                        index: r.index,
                        status: "done",
                        imageUrl: r.imageUrl,
                        variation: r.variation,
                      });
                    }
                    return r;
                  })
                  .catch((e: unknown) => {
                    failed++;
                    const errMsg = e instanceof Error ? e.message : String(e);
                    send({ event: "slot", index: i, status: "error", error: errMsg, variation });
                    return { index: i, variation, error: errMsg } as SlotResult;
                  })
                  .finally(() => {
                    pool.delete(p);
                  });
                pool.add(p);
              };

              const batchDeadline = Date.now() + BATCH_HARD_TIMEOUT_MS;
              for (let i = 0; i < count; i++) {
                if (Date.now() > batchDeadline) {
                  send({ event: "error", code: "BATCH_TIMEOUT", message: "Lote excedeu tempo máximo." });
                  break;
                }
                if (pool.size >= MAX_CONCURRENCY) {
                  await Promise.race(pool);
                }
                enqueue(i);
                if (i < count - 1) await sleep(SLOT_START_STAGGER_MS);
              }
              await Promise.all(pool);

              send({ event: "complete", success, failed, total: count, batchId });
            } catch (e) {
              const msg = e instanceof Error ? e.message : String(e);
              send({ event: "error", code: "BATCH_FAILED", message: msg });
            } finally {
              clearInterval(heartbeat);
              closed = true;
              try {
                controller.close();
              } catch {
                /* ignore */
              }
            }
          },
        });

        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      },
    },
  },
});
