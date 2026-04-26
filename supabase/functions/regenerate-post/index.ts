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

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function firstSentence(text?: string | null) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  return clean.split(/[.!?\n]/).map((s) => s.trim()).find(Boolean) ?? "";
}

function compactTitle(text: string, fallback = "Ação rápida para recuperar seu crédito") {
  const title = firstSentence(text) || fallback;
  return title.length > 78 ? `${title.slice(0, 75).trim()}...` : title;
}

function localHashtags(existing: unknown, category: string) {
  const current = Array.isArray(existing) ? existing.map((h) => String(h)).filter(Boolean).slice(0, 5) : [];
  const defaults = ["#recuperacaodecredito", "#limpenome", "#negociacaodedivida", "#dsvsolucoes", `#${category.replace(/[^a-z0-9]/gi, "").toLowerCase()}`];
  return Array.from(new Set([...current, ...defaults])).slice(0, 8);
}

function buildLocalFallback(params: {
  post: Record<string, unknown>;
  safeHint: Hint;
  targetCategory: string;
  niche: string;
}) {
  const { post, safeHint, targetCategory, niche } = params;
  const previous = {
    title: (post.title as string | null) ?? null,
    caption: String(post.caption ?? ""),
    hashtags: Array.isArray(post.hashtags) ? post.hashtags.map((h) => String(h)) : [],
  };
  const subject = compactTitle(previous.title || previous.caption, "Recupere seu fôlego financeiro");
  const benefit = /cr[eé]dito|d[ií]vida|nome|banco|negocia/i.test(niche)
    ? "limpar o nome e recuperar poder de negociação"
    : "resolver o bloqueio principal com uma ação clara";
  const headlines = [
    `Pare de adiar: ${subject}`,
    "Seu nome pode ser limpo antes da quitação",
    "A dívida não espera — negocie hoje",
  ].map((h) => (h.length > 80 ? `${h.slice(0, 77).trim()}...` : h));

  if (safeHint === "headlines_only") {
    return {
      ok: true,
      generation_mode: "local_fallback",
      warning: "Sem créditos de IA: títulos básicos gerados localmente.",
      headlines,
      previous,
    };
  }

  const current = firstSentence(previous.caption) || subject;
  const templates: Record<Hint, string> = {
    tone_shift: `${current}\n\nAgora com mais firmeza: você não precisa continuar refém dessa pendência. A DSV monta o caminho para ${benefit}.\n\nChame agora e veja sua possibilidade real de acordo.`,
    compress: `${current}\n\nNão espere a dívida crescer. A DSV ajuda você a negociar com estratégia e dar o próximo passo hoje.`,
    category_change: `Novo foco: ${targetCategory}.\n\n${current}\n\nTransforme esse problema em uma decisão objetiva: fale com a DSV e entenda o melhor caminho.`,
    full: `Você pode estar mais perto de resolver isso do que imagina.\n\nA DSV analisa seu caso, mostra opções reais de negociação e orienta o próximo passo para ${benefit}.\n\nEnvie uma mensagem agora.`,
    vary: `${current}\n\nA diferença está em agir antes que a situação pese mais no bolso. Com a DSV, você entende as alternativas e negocia com direção.\n\nVamos conversar?`,
    aggressive: `A dívida não vai desaparecer sozinha.\n\nCada dia parado pode custar mais caro. A DSV entra para orientar sua negociação e acelerar o caminho para ${benefit}.\n\nChame hoje.`,
    pain: `Essa pendência não pesa só no bolso — ela tira tranquilidade.\n\nA DSV ajuda você a sair do sufoco, negociar com estratégia e recuperar controle financeiro.\n\nFale conosco agora.`,
    direct: `Problema: ${current}\n\nSolução DSV: análise objetiva, negociação orientada e próximo passo claro para ${benefit}.\n\nCTA: chame agora.`,
    seller: `Se você quer resolver, o momento é agora.\n\nA DSV mostra o caminho para negociar melhor, evitar que a pendência cresça e recuperar controle.\n\nClique e fale com nossa equipe hoje.`,
    fear_curve: `ALERTA: quanto mais você espera, menos controle tem sobre essa dívida.\n\nOs juros e cobranças podem aumentar a pressão rapidamente.\n\nA DSV ajuda você a agir com estratégia antes que piore. Chame agora.`,
    headlines_only: previous.caption,
  };

  return {
    ok: true,
    generation_mode: "local_fallback",
    warning: "Sem créditos de IA: variação básica gerada localmente.",
    previous,
    next: {
      title: headlines[0],
      caption: templates[safeHint] ?? templates.vary,
      hashtags: localHashtags(previous.hashtags, targetCategory),
      content_category: targetCategory,
    },
  };
}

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
