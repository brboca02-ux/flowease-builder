// Edge function: generate-post-ai
// Returns ALWAYS JSON. Generates caption + hashtags + (optional) image
// + (reels) avatar_script/screen_captions/retention_hook + viral_score
 // + Contextualized generation via GenerationContext.
 //
 // Auth: verify_jwt = true.
 import { createClient } from "https://esm.sh/@supabase/supabase-js@2.47.1";
 import { buildGenerationContext } from "../_shared/generation-context.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const IMAGE_TIMEOUT_MS = 15_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then((v) => {
      clearTimeout(t);
      resolve(v);
    }).catch((e) => {
      clearTimeout(t);
      reject(e);
    });
  });
}

// =============== Viral score (heurística simples) ===============
function viralScore(args: {
  caption: string;
  hashtags: string[];
  hook: string;
}): number {
  let s = 30;
  const firstLine = args.caption.split("\n")[0] ?? "";
  if (firstLine.length > 0 && firstLine.length <= 90) s += 15;
  if (/[?!]|segredo|você|nunca|atenção|descubra|revelad/i.test(firstLine)) s += 15;
  if (/\d/.test(args.caption)) s += 5;
  if (/[\u{1F300}-\u{1FAFF}]/u.test(args.caption)) s += 5;
  if (args.hashtags.length >= 5 && args.hashtags.length <= 10) s += 10;
  if (/cta|comente|compartilhe|salve|clique|dm|chama/i.test(args.caption)) s += 10;
  if (args.hook && args.hook.length <= 90) s += 10;
  return Math.max(0, Math.min(100, s));
}

// =============== Image generation ===============
async function generateImage(args: {
  caption: string;
  topic: string;
  format: "1:1" | "9:16";
  niche: string;
}): Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }> {
  const aspectHint =
    args.format === "9:16"
      ? "Aspect ratio 9:16 vertical (Reels/Story)."
      : "Aspect ratio 1:1 perfect square (Instagram Feed).";

  const prompt = `Crie uma imagem profissional, estética premium "luxo discreto", para Instagram.
${aspectHint}
Nicho: ${args.niche}.
Tema do post: ${args.topic}.
Estilo visual: tipografia minimalista, gradientes sutis, paleta sóbria (preto, dourado, cinza claro), composição editorial, alto contraste.
Sem rostos reconhecíveis. Sem texto longo (apenas 1-3 palavras-chave se necessário).
Atmosfera: conquista, autoridade, liberdade financeira.`;

  try {
    const res = await withTimeout(
      fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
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
      }),
      IMAGE_TIMEOUT_MS,
    );

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Imagem indisponível (HTTP ${res.status}): ${txt.slice(0, 120)}`,
      };
    }
    const body = await res.json();
    const url = body?.choices?.[0]?.message?.images?.[0]?.image_url?.url as
      | string
      | undefined;
    if (!url || !url.startsWith("data:")) {
      return { ok: false, error: "IA não retornou imagem válida" };
    }
    return { ok: true, dataUrl: url };
  } catch (e) {
    const msg = (e as Error).message;
    return {
      ok: false,
      error: msg === "timeout" ? "Imagem demorou mais de 15s" : msg,
    };
  }
}

// =============== Upload to storage ===============
async function uploadDataUrl(args: {
  dataUrl: string;
  userId: string;
  supabase: any;
}): Promise<{ path: string; mime: string } | null> {
  const m = args.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  const mime = m[1] ?? "image/png";
  const b64 = m[2] ?? "";
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  const ext = mime.includes("jpeg") ? "jpg" : "png";
  const filename = `${args.userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await args.supabase.storage
    .from("post-media")
    .upload(filename, bytes, { contentType: mime, upsert: false });
  if (error) {
    console.error("upload failed", error);
    return null;
  }
  return { path: `post-media/${filename}`, mime };
}

// =============== Main handler ===============
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ ok: false, error: "unauthenticated" }, 401);

    const supabase = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      return json({ ok: false, error: "unauthenticated" }, 401);
    }
    const userId = userData.user.id;

    const body = await req.json().catch(() => ({}));
    const topic = String(body.topic ?? "").trim();
    const postType = (body.postType ?? "feed") as "feed" | "reels" | "story";
    const onlyImage = body.only === "image";
    const skipImage = body.skipImage === true;
    const skipCache = body.skipCache === true;

    if (!topic) return json({ ok: false, error: "topic obrigatório" }, 400);
    // Limite generoso: prompts detalhados (briefings, planos de ação) podem
    // facilmente passar de 500 chars. 8000 cobre praticamente qualquer caso
    // sem estourar contexto dos modelos (Gemini/GPT-5 aceitam muito mais).
    if (topic.length > 8000) {
      return json({ ok: false, error: "topic muito longo (máx 8000 caracteres)" }, 400);
    }

     const { data: profile } = await supabase
       .from("user_content_profile")
       .select("*")
       .eq("user_id", userId)
       .maybeSingle();

     const ctx = buildGenerationContext(profile, `gen-${userId}-${Date.now()}`);
     const niche = ctx.niche;

    const imageFormat: "1:1" | "9:16" =
      postType === "feed" ? "1:1" : "9:16";

    // ---------- Branch: only image ----------
    if (onlyImage) {
      const img = await generateImage({
        caption: "",
        topic,
        format: imageFormat,
        niche,
      });
      if (!img.ok) {
        return json({ ok: true, image: { ok: false, error: img.error } });
      }
      const up = await uploadDataUrl({
        dataUrl: img.dataUrl,
        userId,
        supabase,
      });
      if (!up) {
        return json({
          ok: true,
          image: { ok: false, error: "Falha ao salvar imagem" },
        });
      }
      return json({
        ok: true,
        image: {
          ok: true,
          storage_path: up.path,
          mime: up.mime,
          format: imageFormat,
        },
      });
    }

     const system = `Você é um Social Media Senior e estrategista de conteúdo.
Marca: ${ctx.company_name}
Nicho: ${ctx.niche}
Público-alvo: ${ctx.target_audience}
Tom de voz: ${ctx.communication_tone}
Oferta principal: ${ctx.core_offer}
CTA Sugerido: ${ctx.primary_cta}
${ctx.signature_phrases.length > 0 ? `Frases de assinatura: ${ctx.signature_phrases.join(' | ')}` : ''}
${ctx.forbidden_topics.length > 0 ? `TÓPICOS PROIBIDOS: ${ctx.forbidden_topics.join(', ')}` : ''}
${ctx.keywords.length > 0 ? `Palavras-chave: ${ctx.keywords.join(', ')}` : ''}

NÃO mencione localizações específicas (cidades, estados) a menos que constem no nicho/marca.

FORMATO: ${postType.toUpperCase()}
${postType === "reels" ? "Foco em retenção nos primeiros 3s, roteiro para vídeo curto." : ""}

Responda APENAS JSON puro:
{
  "caption": "legenda persuasiva (máx 2200 chars)",
  "hashtags": ["#tag1", "#tag2"],
  "open_loop": "gancho inicial de impacto",
  "retention_hook": "gancho de retenção final",
  "next_post_suggestion": "ideia para o próximo post",
  "avatar_script": "${postType === 'reels' ? 'roteiro de fala com [pausa]' : ''}",
  "screen_captions": ${postType === 'reels' ? '["texto 1", "texto 2"]' : '[]'}
}`;

    const userMsg = `Tema do post: ${topic}`;

    const bodyPayload = {
      model: GEMINI_API_KEY ? "google/gemini-2.5-flash" : "google/gemini-2.5-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: userMsg },
      ],
      response_format: { type: "json_object" },
    };

    const aiRes = await fetch(
      GEMINI_API_KEY 
        ? `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` 
        : "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${GEMINI_API_KEY || LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyPayload),
      },
    );

    if (aiRes.status === 429) {
      return json(
        {
          ok: false,
          error: "Limite de requisições atingido. Aguarde alguns minutos.",
        },
        429,
      );
    }
    if (aiRes.status === 402) {
      return json(
        {
          ok: false,
          error:
            "Créditos de IA esgotados. Adicione créditos na sua workspace.",
        },
        402,
      );
    }
    if (!aiRes.ok) {
      const text = await aiRes.text().catch(() => "");
      return json(
        {
          ok: false,
          error: `IA indisponível (HTTP ${aiRes.status}): ${text.slice(0, 200)}`,
        },
        502,
      );
    }

    const data = await aiRes.json();
    const raw = data?.choices?.[0]?.message?.content ?? "{}";
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      return json(
        { ok: false, error: "Resposta da IA inválida (JSON malformado)" },
        502,
      );
    }

    const caption = String(parsed.caption ?? "").trim();
    const hashtagsRaw = Array.isArray(parsed.hashtags) ? parsed.hashtags : [];
    const hashtags = hashtagsRaw
      .map((h) => String(h).trim())
      .filter(Boolean)
      .map((h) => (h.startsWith("#") ? h : `#${h}`))
      .slice(0, 10);

    if (!caption) {
      return json(
        { ok: false, error: "IA não retornou legenda. Tente reformular." },
        502,
      );
    }

    const open_loop = String(parsed.open_loop ?? "").trim();
    const retention_hook = String(parsed.retention_hook ?? "").trim();
    const next_post_suggestion = String(
      parsed.next_post_suggestion ?? "",
    ).trim();
    const avatar_script =
      postType === "reels" ? String(parsed.avatar_script ?? "").trim() : "";
    const screen_captions =
      postType === "reels" && Array.isArray(parsed.screen_captions)
        ? (parsed.screen_captions as unknown[])
            .map((s) => String(s).trim())
            .filter(Boolean)
            .slice(0, 5)
        : [];

     const score = viralScore({ caption, hashtags, hook: open_loop });

    // Log usage (best-effort)
    void supabase
      .from("ai_usage_log")
      .insert({ user_id: userId, function_name: "generate-post-ai" });

    // ---------- Image branch (with cache) ----------
    let image:
      | {
          ok: true;
          storage_path: string;
          mime: string;
          format: "1:1" | "9:16";
          cached?: boolean;
        }
      | { ok: false; error: string }
      | null = null;

    if (!skipImage) {
      const cacheKey = await sha256Hex(
        `${imageFormat}|${niche}|${topic.toLowerCase()}`,
      );

      // Try cache
      if (!skipCache) {
        const { data: hit } = await supabase
          .from("ai_media_cache")
          .select("storage_path, mime, format")
          .eq("user_id", userId)
          .eq("cache_key", cacheKey)
          .maybeSingle();
        if (hit) {
          image = {
            ok: true,
            storage_path: hit.storage_path,
            mime: hit.mime,
            format: (hit.format as "1:1" | "9:16") ?? imageFormat,
            cached: true,
          };
        }
      }

      if (!image) {
        const img = await generateImage({
          caption,
          topic,
          format: imageFormat,
          niche,
        });
        if (img.ok) {
          const up = await uploadDataUrl({
            dataUrl: img.dataUrl,
            userId,
            supabase,
          });
          if (up) {
            image = {
              ok: true,
              storage_path: up.path,
              mime: up.mime,
              format: imageFormat,
            };
            // Save cache (best-effort)
            void supabase.from("ai_media_cache").insert({
              user_id: userId,
              cache_key: cacheKey,
              storage_path: up.path,
              mime: up.mime,
              format: imageFormat,
            });
          } else {
            image = { ok: false, error: "Falha ao salvar imagem" };
          }
        } else {
          image = { ok: false, error: img.error };
        }
      }
    }

    return json({
      ok: true,
      caption,
      hashtags,
      open_loop,
      retention_hook,
      next_post_suggestion,
      avatar_script,
      screen_captions,
      viral_score: score,
       dsv_compliance: { ok: true, warnings: [] },
      image,
    });
  } catch (e) {
    console.error("generate-post-ai error", e);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
