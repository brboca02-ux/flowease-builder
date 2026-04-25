/**
 * generate-post-image — Gera imagem para post Instagram usando Gemini 2.5 Flash Image (Nano Banana)
 * via API direta do Google (GEMINI_API_KEY) com fallback opcional para Lovable AI Gateway.
 * Salva no bucket post-media e atualiza instagram_posts.media_url.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string } {
  const m = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!m) throw new Error("Invalid data URL");
  const mime = m[1];
  const b64 = m[2];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime };
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Gera imagem usando Gemini API direta (preferencial - usa GEMINI_API_KEY do Google Cloud)
 */
async function generateWithGeminiDirect(prompt: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!GEMINI_API_KEY) return null;

  const model = "gemini-2.5-flash-image";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ["IMAGE", "TEXT"],
      },
    }),
  });

  if (!res.ok) {
    const t = await res.text();
    console.error("Gemini direct error:", res.status, t);
    return null;
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  for (const p of parts) {
    if (p.inlineData?.data) {
      return {
        bytes: base64ToBytes(p.inlineData.data),
        mime: p.inlineData.mimeType ?? "image/png",
      };
    }
  }
  console.error("Gemini direct: no image in response", JSON.stringify(data).slice(0, 500));
  return null;
}

/**
 * Fallback: Lovable AI Gateway (pode dar 402 se sem créditos)
 */
async function generateWithLovableGateway(prompt: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!LOVABLE_API_KEY) return null;

  const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-image",
      messages: [{ role: "user", content: prompt }],
      modalities: ["image", "text"],
    }),
  });

  if (!aiRes.ok) {
    const t = await aiRes.text();
    console.error("Lovable gateway error:", aiRes.status, t);
    return null;
  }

  const aiData = await aiRes.json();
  const imageUrl: string | undefined = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!imageUrl?.startsWith("data:")) return null;
  return dataUrlToBytes(imageUrl);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ ok: false, error: "unauthenticated" }, 401);

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) return json({ ok: false, error: "unauthenticated" }, 401);

    const { post_id, style_hint } = await req.json().catch(() => ({}));
    if (!post_id) return json({ ok: false, error: "post_id obrigatório" }, 400);

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: post } = await admin
      .from("instagram_posts")
      .select("id, user_id, title, caption, content_category, post_type")
      .eq("id", post_id)
      .eq("user_id", userData.user.id)
      .maybeSingle();
    if (!post) return json({ ok: false, error: "post não encontrado" }, 404);

    const { data: cp } = await admin
      .from("user_content_profile")
      .select("niche, voice_tone, brand_palette, instagram_safe_palette")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    const niche = cp?.niche ?? "DSV Soluções — Recuperação de Crédito";
    const palette = (cp?.instagram_safe_palette as { primary?: string; accent?: string } | null)
      ?? { primary: "#1E3A8A", accent: "#C9A84C" };

    const aspect = post.post_type === "reels" || post.post_type === "story"
      ? "9:16 (1080x1920 vertical)"
      : "4:5 (1080x1350 retrato Instagram feed)";

    const summary = (post.caption || "").slice(0, 280);
    const category = post.content_category ?? "educational";

    const prompt = `Crie uma imagem profissional para Instagram, formato ${aspect}, sem texto sobreposto.
Nicho: ${niche}.
Categoria: ${category}.
Tom visual: limpo, premium, paleta principal ${palette.primary} (azul corporativo) e acento ${palette.accent} (dourado).
Estilo: fotografia editorial moderna, iluminação cinematográfica suave, profundidade de campo.
Tema do post: ${post.title ?? summary}.
Contexto: ${summary}.
${style_hint ? `Direção extra: ${style_hint}.` : ""}
Importante: sem palavras, sem letras, sem logos. Apenas imagem cativante que ilustre o tema.`;

    // 1) Tentar Gemini direto (GEMINI_API_KEY)
    let result = await generateWithGeminiDirect(prompt);
    let source = "gemini_direct";

    // 2) Fallback Lovable Gateway
    if (!result) {
      console.log("Gemini direct falhou, tentando Lovable Gateway...");
      result = await generateWithLovableGateway(prompt);
      source = "lovable_gateway";
    }

    if (!result) {
      return json({ ok: false, error: "image_generation_failed" }, 500);
    }

    const { bytes, mime } = result;
    const ext = mime.includes("png") ? "png" : mime.includes("jpeg") ? "jpg" : "png";
    const objectPath = `${userData.user.id}/${post_id}-${Date.now()}.${ext}`;

    const { error: upErr } = await admin.storage
      .from("post-media")
      .upload(objectPath, bytes, { contentType: mime, upsert: true });

    if (upErr) {
      console.error("Storage upload error:", upErr.message);
      return json({ ok: false, error: "storage_upload_failed" }, 500);
    }

    const storageRef = `post-media/${objectPath}`;

    await admin
      .from("instagram_posts")
      .update({
        media_url: storageRef,
        media_type: mime,
        updated_at: new Date().toISOString(),
      })
      .eq("id", post_id);

    await admin.from("post_events").insert({
      post_id,
      user_id: userData.user.id,
      event_type: "media_generated",
      payload: { source, path: storageRef, style_hint: style_hint ?? null },
    });

    const { data: signed } = await admin.storage
      .from("post-media")
      .createSignedUrl(objectPath, 60 * 60 * 24);

    return json({
      ok: true,
      media_url: storageRef,
      preview_url: signed?.signedUrl ?? null,
      mime,
      source,
    });
  } catch (e) {
    console.error("generate-post-image error:", e);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
