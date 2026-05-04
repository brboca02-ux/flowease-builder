// Edge function: regenerate a single post's caption with a hint (tone, compress, category, full, DSV pain hints, headlines)
 import { createClient } from "https://esm.sh/@supabase/supabase-js@2.47.1";
 import { buildGenerationContext } from "../_shared/generation-context.ts";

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

 function buildLocalFallback(params: {
   post: Record<string, unknown>;
   safeHint: Hint;
   targetCategory: string;
   ctx: any;
 }) {
   const { post, safeHint, targetCategory, ctx } = params;
  const previous = {
    title: (post.title as string | null) ?? null,
    caption: String(post.caption ?? ""),
    hashtags: Array.isArray(post.hashtags) ? post.hashtags.map((h) => String(h)) : [],
  };
   const subject = compactTitle(previous.title || previous.caption, `Foco em ${ctx.niche}`);
   const benefit = ctx.core_offer;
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
     tone_shift: `${current}\n\nAgora com mais firmeza: ${ctx.company_name} é a sua melhor escolha. ${ctx.primary_cta}`,
     compress: `${current}\n\n${ctx.core_offer}. Agir agora faz a diferença.`,
     category_change: `Novo foco: ${targetCategory}.\n\n${current}\n\nDescubra como podemos te ajudar com ${ctx.niche}.`,
     full: `O melhor momento para agir em ${ctx.niche} é agora.\n\n${ctx.core_offer}.\n\n${ctx.primary_cta}`,
     vary: `${current}\n\nA diferença está em escolher a estratégia certa para ${ctx.niche}. Vamos conversar?`,
     aggressive: `Você não pode esperar mais.\n\nCada dia parado custa caro em ${ctx.niche}. Fale com ${ctx.company_name} hoje.`,
     pain: `Não deixe que os desafios de ${ctx.niche} tirem sua paz.\n\n${ctx.company_name} ajuda você a ter mais controle e resultados.\n\n${ctx.primary_cta}`,
     direct: `Desafio: ${current}\n\nSolução: ${ctx.core_offer}.\n\nCTA: ${ctx.primary_cta}`,
     seller: `Se você quer resultados reais em ${ctx.niche}, fale conosco.\n\nMostramos o caminho para ${ctx.core_offer}.\n\n${ctx.primary_cta}`,
     fear_curve: `ALERTA: o cenário de ${ctx.niche} muda rápido.\n\nNão fique para trás. A ${ctx.company_name} te protege e orienta.`,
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
    if (!authHeader) return json({ error: "unauthenticated" }, 401);

    const supabase = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return json({ error: "unauthenticated" }, 401);

    const { post_id, hint = "vary", new_category } = await req.json();
    if (!post_id) return json({ error: "post_id obrigatório" }, 400);

    const { data: post } = await supabase
      .from("instagram_posts")
      .select("*")
      .eq("id", post_id)
      .maybeSingle();
    if (!post) return json({ error: "post não encontrado" }, 404);

    const { data: cp } = await supabase
      .from("user_content_profile")
      .select("*")
      .eq("user_id", userData.user.id)
      .maybeSingle();
     const ctx = buildGenerationContext(cp, `regen-${post_id}-${Date.now()}`);

    const targetCategory = new_category ?? post.content_category ?? "educational";
    const safeHint = (HINT_PROMPTS[hint as Hint] ? hint : "vary") as Hint;
    const hintPrompt = HINT_PROMPTS[safeHint];
    const isHeadlinesOnly = safeHint === "headlines_only";

     const system = `Você é um copywriter sênior e estrategista.
 Marca: ${ctx.company_name} | Nicho: ${ctx.niche}
 Público: ${ctx.target_audience} | Tom: ${ctx.communication_tone}
 Oferta: ${ctx.core_offer} | CTA: ${ctx.primary_cta}
 
 Categoria alvo: ${targetCategory}
 ${isHeadlinesOnly ? 'Responda APENAS JSON: {"headlines":["t1","t2","t3"]}' : 'Responda APENAS JSON: {"title":"...","caption":"...","hashtags":["#a","#b"]}'}`;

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
     if (aiRes.status === 429 || aiRes.status === 402)
       return json(buildLocalFallback({ post, safeHint, targetCategory, ctx }));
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
      return json(
        {
          ok: true,
          generation_mode: "ai",
          headlines,
          previous: { title: post.title, caption: post.caption, hashtags: post.hashtags },
        },
      );
    }

    return json(
      {
        ok: true,
        generation_mode: "ai",
        previous: { title: post.title, caption: post.caption, hashtags: post.hashtags },
        next: {
          title: parsed.title ?? post.title,
          caption: parsed.caption ?? post.caption,
          hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags : post.hashtags,
          content_category: targetCategory,
        },
      },
    );
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
});
