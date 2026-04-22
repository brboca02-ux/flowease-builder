// Edge function: generate a NEW Instagram post (caption + hashtags) from a topic.
// Uses the Lovable AI Gateway. Auth required (verify_jwt = true).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "unauthenticated" }, 401);

    const supabase = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return json({ error: "unauthenticated" }, 401);

    const body = await req.json().catch(() => ({}));
    const topic = String(body.topic ?? "").trim();
    const postType = (body.postType ?? "feed") as "feed" | "reels" | "story";
    if (!topic) return json({ error: "topic obrigatório" }, 400);
    if (topic.length > 500) return json({ error: "topic muito longo" }, 400);

    // Pull voice/niche from user content profile if available
    const { data: cp } = await supabase
      .from("user_content_profile")
      .select("niche, voice_tone")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    const niche =
      cp?.niche ?? "DSV Soluções — Recuperação de Crédito em Joinville/SC";
    const voice = cp?.voice_tone ?? "Autoridade empática";

    const formatHint =
      postType === "reels"
        ? "Formato REELS: hook nos 3 primeiros segundos, frases curtas, CTA forte no final."
        : postType === "story"
          ? "Formato STORY: super curto (máx 280 chars), 1 ideia, 1 CTA, sem parágrafos longos."
          : "Formato FEED: hook impactante na 1ª linha, corpo escaneável (bullets/quebras), CTA claro.";

    const system = `Você é um Social Media Sr DSV (Joinville/SC).
Voz: ${voice}.
Nicho: ${niche}.
${formatHint}
REGRAS DE OURO DSV: pagamento SEMPRE antes do protocolo. Nome PODE ser limpo ANTES da quitação.
Responda APENAS com JSON puro no formato:
{"caption":"...","hashtags":["#a","#b","#c"]}
- caption: máx 2200 chars, em português brasileiro, com emojis naturais.
- hashtags: 5 a 10 itens, cada um começando com #, sem espaços.`;

    const user = `Tema do post: ${topic}`;

    const aiRes = await fetch(
      "https://ai.gateway.lovable.dev/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${LOVABLE_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "google/gemini-2.5-flash",
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          response_format: { type: "json_object" },
        }),
      },
    );

    if (aiRes.status === 429) {
      return json(
        { error: "Limite de requisições atingido. Aguarde alguns minutos." },
        429,
      );
    }
    if (aiRes.status === 402) {
      return json(
        {
          error:
            "Créditos de IA esgotados. Adicione créditos na sua workspace.",
        },
        402,
      );
    }
    if (!aiRes.ok) {
      const text = await aiRes.text().catch(() => "");
      return json(
        { error: `IA indisponível (HTTP ${aiRes.status}): ${text.slice(0, 200)}` },
        502,
      );
    }

    const data = await aiRes.json();
    const raw = data?.choices?.[0]?.message?.content ?? "{}";
    let parsed: { caption?: string; hashtags?: unknown };
    try {
      parsed = JSON.parse(raw);
    } catch {
      return json({ error: "Resposta da IA inválida (JSON malformado)" }, 502);
    }

    const caption = String(parsed.caption ?? "").trim();
    const hashtagsRaw = Array.isArray(parsed.hashtags) ? parsed.hashtags : [];
    const hashtags = hashtagsRaw
      .map((h) => String(h).trim())
      .filter(Boolean)
      .map((h) => (h.startsWith("#") ? h : `#${h}`))
      .slice(0, 10);

    if (!caption) {
      return json({ error: "IA não retornou legenda. Tente reformular." }, 502);
    }

    return json({ ok: true, caption, hashtags });
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
