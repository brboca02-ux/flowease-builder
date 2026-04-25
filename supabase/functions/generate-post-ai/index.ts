// Edge function: generate-post-ai
// Returns ALWAYS JSON. Generates caption + hashtags + (optional) image
// + (reels) avatar_script/screen_captions/retention_hook + viral_score
// + DSV compliance check + jornada sequencial.
//
// Auth: verify_jwt = true.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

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

// =============== DSV compliance check (heurística) ===============
function dsvCompliance(caption: string): {
  ok: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];
  const c = caption.toLowerCase();
  const credito = /(crédito|credito|score|nome sujo|serasa|spc|negativ|protocolo|limpeza|limpar)/.test(
    c,
  );
  const pagamentoAntes =
    /(pagamento.*(antes|previo|prévio).*(protocolo|procedimento|servi[çc]o))|(antes do protocolo)|(antes de iniciar)/.test(
      c,
    );
  if (credito && !pagamentoAntes) {
    warnings.push(
      "Tema sobre crédito sem reforçar a regra: pagamento sempre antes do protocolo.",
    );
  }
  if (/garantimos.*100%|100%.*garantido|garantia total/.test(c)) {
    warnings.push("Evite promessas absolutas (100% garantido).");
  }
  return { ok: warnings.length === 0, warnings };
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
  supabase: ReturnType<typeof createClient>;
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

    const { data: cp } = await supabase
      .from("user_content_profile")
      .select("niche, voice_tone")
      .eq("user_id", userId)
      .maybeSingle();

    const niche =
      cp?.niche ?? "DSV Soluções — Recuperação de Crédito";
    const voice = cp?.voice_tone ?? "Autoridade empática";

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

    // ---------- Text generation ----------
    const formatHint =
      postType === "reels"
        ? "Formato REELS: hook nos 1.5 primeiros segundos (open loop), frases curtas, CTA forte no final."
        : postType === "story"
          ? "Formato STORY: super curto (máx 280 chars), 1 ideia, 1 CTA."
          : "Formato FEED: hook impactante na 1ª linha, corpo escaneável, CTA claro.";

    const reelsExtra =
      postType === "reels"
        ? `Inclua "avatar_script" (com marcações [pausa] e [ênfase], 30-60s falados) e "screen_captions" (3-5 frases curtas para legenda de tela).`
        : `"avatar_script" e "screen_captions" devem ser strings/arrays vazias.`;

    const system = `Você é um Social Media Sr DSV e copywriter de neuromarketing.
Voz: ${voice}.
Nicho: ${niche}.
NÃO mencione cidades, estados ou regiões a menos que apareçam explicitamente no Nicho acima.
${formatHint}

REGRAS DE OURO DSV (INEGOCIÁVEIS):
- Pagamento SEMPRE antes do protocolo.
- Nome PODE ser limpo ANTES da quitação.
- Quando o tema envolver crédito/score/limpeza, mencione explicitamente que o pagamento é antes do protocolo.
- Envolva a regra em narrativa de "conquista da liberdade financeira" — emocional, não burocrático.

DIRETRIZES DE NEUROMARKETING (OBRIGATÓRIAS):
- Open Loop: abra uma curiosidade insustentável no início ("existe um segredo que...", "ninguém te conta que...").
- Nudge Theory: termine com gancho de retenção que leve à próxima ação (clicar no perfil, ver próximo post, comentar palavra).
- Storytelling: sugira uma "next_post_suggestion" (continuação para amanhã, 1 frase).
- Use copywriting persuasivo: prova social, escassez sutil, contraste (antes/depois).

${reelsExtra}

Responda APENAS com JSON puro nesse shape exato:
{
  "caption": "...",
  "hashtags": ["#a","#b"],
  "open_loop": "frase curta de abertura (até 90 chars)",
  "retention_hook": "gancho final (até 120 chars)",
  "next_post_suggestion": "ideia da continuação (até 140 chars)",
  "avatar_script": "...",
  "screen_captions": ["...","..."]
}
- caption: máx 2200 chars, em pt-BR, com emojis naturais.
- hashtags: 5 a 10 itens.`;

    const userMsg = `Tema do post: ${topic}`;

    const bodyPayload = {
      model: GEMINI_API_KEY ? "gemini-2.0-flash" : "google/gemini-2.0-flash",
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

    const compliance = dsvCompliance(caption);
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
      dsv_compliance: compliance,
      image,
    });
  } catch (e) {
    console.error("generate-post-ai error", e);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
