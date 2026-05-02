import { handleSingleQuery } from "@/lib/supabase-utils";
/**
 * Acelera IA — regenera 1 slot do lote sem refazer todos.
 *
 * Pipeline:
 *  1. Auth via Bearer (publishable client + getClaims).
 *  2. Carrega o slot existente (acelera_creatives) — valida posse.
 *  3. Marca status='processing'.
 *  4. Chama Lovable AI Gateway com mesmo prompt/refImage do slot.
 *  5. Retry 1× em 429/timeout (jitter).
 *  6. Upload base64 → bucket acelera-creatives.
 *  7. Marca status='done' + image_url, ou 'error' + error_message.
 *
 * Retorna JSON síncrono (não SSE — apenas 1 slot).
 */

import { createFileRoute } from "@tanstack/react-router";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";

const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const IMAGE_MODEL = "google/gemini-2.5-flash-image";
const STORAGE_BUCKET = "acelera-creatives";
const SLOT_TIMEOUT_MS = 50_000;

type AdminClient = SupabaseClient<Database>;

interface RegenerateBody {
  batchId?: unknown;
  slotIndex?: unknown;
}

function jsonError(message: string, status = 400, code?: string): Response {
  return new Response(JSON.stringify({ error: message, code }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function jsonOk(payload: Record<string, unknown>): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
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

  // sufixo único para invalidar cache do navegador (mesma URL serviria a imagem antiga)
  const path = `${args.userId}/${args.batchId}/${String(args.index).padStart(3, "0")}-${Date.now().toString(36)}.${ext}`;
  const { error } = await args.admin.storage
    .from(STORAGE_BUCKET)
    .upload(path, bytes, { contentType: mime, upsert: true });
  if (error) throw new Error(`STORAGE_${error.message}`);

  const { data: pub } = args.admin.storage.from(STORAGE_BUCKET).getPublicUrl(path);
  if (!pub?.publicUrl) throw new Error("STORAGE_NO_PUBLIC_URL");
  return pub.publicUrl;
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

export const Route = createFileRoute("/api/acelera/regenerate-slot")({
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

        let body: RegenerateBody;
        try {
          body = (await request.json()) as RegenerateBody;
        } catch {
          return jsonError("Invalid JSON", 400, "BAD_JSON");
        }

        const batchId = String(body.batchId || "").trim();
        const slotIndex = Number(body.slotIndex);
        if (!batchId) return jsonError("batchId obrigatório", 400, "BAD_BATCH");
        if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 47) {
          return jsonError("slotIndex inválido", 400, "BAD_SLOT");
        }

        const admin = supabaseAdmin as unknown as AdminClient;

        // 1. valida posse + carrega prompt original
        const lookupQuery = admin
          .from("acelera_creatives")
          .select("user_id, prompt, reference_image_url, variation")
          .eq("batch_id", batchId)
          .eq("slot_index", slotIndex)
          .maybeSingle();

        const slot = await handleSingleQuery<any>(lookupQuery, {
          table: "acelera_creatives",
          operation: "select",
          filter: `batch_id=${batchId},index=${slotIndex}`,
          origin: "regenerate-slot"
        }).catch((err) => {
          console.error("[regenerate-slot] Error:", err);
          return null;
        });

        if (!slot) return jsonError("Slot não encontrado ou erro de integridade", 404, "NOT_FOUND");
        if (slot.user_id !== userId) return jsonError("Acesso negado", 403, "FORBIDDEN");
        if (!slot.prompt) return jsonError("Slot sem prompt — regere o lote", 400, "NO_PROMPT");
        if (!slot.reference_image_url) {
          return jsonError("Slot sem imagem de referência", 400, "NO_REF");
        }

        // 2. marca processing
        await admin
          .from("acelera_creatives")
          .update({ status: "processing", error_message: null })
          .eq("batch_id", batchId)
          .eq("slot_index", slotIndex);

        // 3. tenta gerar (até 2 tentativas)
        let lastErr: unknown = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), SLOT_TIMEOUT_MS);
          try {
            const dataUrl = await callImageModel({
              prompt: slot.prompt,
              referenceImageUrl: slot.reference_image_url,
              signal: ctrl.signal,
            });
            clearTimeout(timer);
            const url = await uploadDataUrl({
              admin,
              userId,
              batchId,
              index: slotIndex,
              dataUrl,
            });
            await admin
              .from("acelera_creatives")
              .update({ status: "done", image_url: url, error_message: null })
              .eq("batch_id", batchId)
              .eq("slot_index", slotIndex);
            return jsonOk({
              ok: true,
              slotIndex,
              imageUrl: url,
              variation: slot.variation,
            });
          } catch (e) {
            clearTimeout(timer);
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
        await admin
          .from("acelera_creatives")
          .update({ status: "error", error_message: errMsg.slice(0, 500) })
          .eq("batch_id", batchId)
          .eq("slot_index", slotIndex);

        // mapeia código amigável
        let code = "GENERATE_FAILED";
        if (/RATE_LIMIT/i.test(errMsg)) code = "RATE_LIMIT";
        else if (/PAYMENT_REQUIRED/i.test(errMsg)) code = "PAYMENT_REQUIRED";
        else if (/timeout|aborted|AbortError/i.test(errMsg)) code = "TIMEOUT";

        return jsonError(errMsg, 500, code);
      },
    },
  },
});
