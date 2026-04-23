// Edge function: regenerate a single post's caption with a hint (tone, compress, category, full, DSV pain hints, headlines)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

type Hint =
  | "tone_shift"
  | "compress"
  | "category_change"
  | "full"
  | "vary"
  | "aggressive"
  | "pain"
  | "direct"
  | "seller"
  | "fear_curve"
  | "headlines_only";

const HINT_PROMPTS: Record<Hint, string> = {
  tone_shift:
    "Reescreva mantendo o tema mas com TOM DIFERENTE (mais provocativo / autoridade firme).",
  compress: "Reescreva MUITO MAIS CURTO (máx 500 chars), mantendo o ponto principal e CTA.",
  category_change: "Reescreva mudando a categoria de conteúdo conforme solicitado abaixo.",
  full: "Refaça do ZERO mantendo apenas a categoria e horário.",
  vary: "Crie uma VARIAÇÃO mantendo a estrutura geral mas com palavras e exemplos diferentes.",
  aggressive:
    "Reescreva de forma MUITO MAIS AGRESSIVA. Use gatilhos de urgência (agora, hoje, antes que…), escassez (vagas limitadas), perda potencial. Quebre objeções com firmeza. Sem suavização, sem 'talvez'. Direto, vendedor, com mordida.",
  pain: "AUMENTE A DOR. Substitua TODOS os termos neutros por palavras de impacto psicológico: 'resolver pendência' vira 'eliminar a cobrança que te sufoca'; 'inadimplência' vira 'a armadilha que tira seu sono'. Use: sufoco, refém, armadilha, perda de sono, banco te vigiando, juros que devoram. Mantenha a estrutura mas EMOCIONE com dor real.",
  direct:
    "MUITO MAIS DIRETO. Corte 100% das palavras de preenchimento. Estrutura obrigatória: PROBLEMA (1 linha) → SOLUÇÃO DSV (2 linhas) → CTA (1 linha). Sem floreio, sem introdução. Vai direto.",
  seller:
    "MENOS BONITO, MUITO MAIS VENDEDOR. 80% do texto deve ser CTA explícito + perda potencial se o cliente não agir AGORA. Pense num vendedor de elite: cada frase puxa pra ação. Use 'você vai perder', 'antes que', 'só hoje'. Foco TOTAL em conversão.",
  fear_curve:
    "Aplique a CURVA DO MEDO em 3 atos OBRIGATORIAMENTE estruturados:\n1) ALERTA (hook de medo, ex: 'O banco já sabe que você recebeu seu salário.')\n2) ESCALADA DA DOR (ex: 'Em 48h os juros compostos vão devorar sua margem de negociação.')\n3) ALÍVIO DSV (ex: 'Nós paramos o relógio agora. Recupere seu fôlego financeiro antes que o bloqueio aconteça.')\nO post DEVE começar com o hook de medo. Sem suavização. Tom: vendedor de elite que protege.",
  headlines_only:
    "Gere APENAS 3 títulos alternativos AGRESSIVOS para este post (cada um com no máximo 80 caracteres). Os 3 devem ser hooks de impacto: medo, urgência, ou quebra de padrão. Não escreva caption nem hashtags.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader)
      return new Response(JSON.stringify({ error: "unauthenticated" }), {
        status: 401,
        headers: { ...CORS, "Content-Type": "application/json" },
      });

    const supabase = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user)
      return new Response(JSON.stringify({ error: "unauthenticated" }), {
        status: 401,
        headers: { ...CORS, "Content-Type": "application/json" },
      });

    const { post_id, hint = "vary", new_category } = await req.json();
    if (!post_id)
      return new Response(JSON.stringify({ error: "post_id obrigatório" }), {
        status: 400,
        headers: { ...CORS, "Content-Type": "application/json" },
      });

    const { data: post } = await supabase
      .from("instagram_posts")
      .select("*")
      .eq("id", post_id)
      .maybeSingle();
    if (!post)
      return new Response(JSON.stringify({ error: "post não encontrado" }), {
        status: 404,
        headers: { ...CORS, "Content-Type": "application/json" },
      });

    const { data: cp } = await supabase
      .from("user_content_profile")
      .select("*")
      .eq("user_id", userData.user.id)
      .maybeSingle();
    const niche = cp?.niche ?? "DSV Soluções — Recuperação de Crédito";
    const voice = cp?.voice_tone ?? "Autoridade empática";

    const targetCategory = new_category ?? post.content_category ?? "educational";
    const safeHint = (HINT_PROMPTS[hint as Hint] ? hint : "vary") as Hint;
    const hintPrompt = HINT_PROMPTS[safeHint];
    const isHeadlinesOnly = safeHint === "headlines_only";

    const system = isHeadlinesOnly
      ? `Você é um copywriter Sr DSV especializado em hooks de Instagram.
REGRAS DE OURO DSV: pagamento SEMPRE antes do protocolo. Nome PODE ser limpo ANTES da quitação.
NÃO mencione cidades, estados ou regiões a menos que apareçam explicitamente no NICHO acima.
Responda APENAS com JSON puro: {"headlines":["título 1","título 2","título 3"]}`
      : `Você é um Social Media Sr DSV. Voz: ${voice}. Nicho: ${niche}.
REGRAS DE OURO DSV: pagamento SEMPRE antes do protocolo. Nome PODE ser limpo ANTES da quitação.
NÃO mencione cidades, estados ou regiões a menos que apareçam explicitamente no NICHO acima.
Categoria alvo: ${targetCategory}.
Responda APENAS com JSON puro: {"title":"...","caption":"...","hashtags":["#a","#b","#c"]}`;

    const user = `${hintPrompt}

POST ATUAL:
Title: ${post.title ?? "(sem título)"}
Caption: ${post.caption}
Hashtags: ${(post.hashtags ?? []).join(" ")}`;

    const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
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
    });
    if (aiRes.status === 429)
      return new Response(JSON.stringify({ error: "Rate limit. Aguarde alguns minutos." }), {
        status: 429,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    if (aiRes.status === 402)
      return new Response(JSON.stringify({ error: "Créditos esgotados." }), {
        status: 402,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    if (!aiRes.ok)
      return new Response(JSON.stringify({ error: `AI ${aiRes.status}` }), {
        status: 500,
        headers: { ...CORS, "Content-Type": "application/json" },
      });

    const data = await aiRes.json();
    const raw = data.choices?.[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(raw);

    if (isHeadlinesOnly) {
      const headlines = Array.isArray(parsed.headlines)
        ? parsed.headlines.map((h: unknown) => String(h)).slice(0, 3)
        : [];
      return new Response(
        JSON.stringify({
          ok: true,
          headlines,
          previous: { title: post.title, caption: post.caption, hashtags: post.hashtags },
        }),
        { headers: { ...CORS, "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        ok: true,
        previous: { title: post.title, caption: post.caption, hashtags: post.hashtags },
        next: {
          title: parsed.title ?? post.title,
          caption: parsed.caption ?? post.caption,
          hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : post.hashtags,
          content_category: targetCategory,
        },
      }),
      { headers: { ...CORS, "Content-Type": "application/json" } },
    );
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
