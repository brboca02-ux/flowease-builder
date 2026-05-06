// Edge function: generate-title-draft
// Gera um rascunho ESTRUTURADO (hook, contexto, desenvolvimento, insight, cta)
// a partir de UM título específico + estilo, reusando análise cacheada em trend_items.
// Custo: 1 chamada de IA, ~4-6s. Usado pelo modal de "explorar título".

import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const AI_GATEWAY = GEMINI_API_KEY
  ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
  : "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = GEMINI_API_KEY ? "google/gemini-2.5-flash" : "google/gemini-2.5-flash";

const STYLE_PLAYBOOKS: Record<string, string> = {
  viral:
    "Tom VIRAL: hook ultra forte (curiosidade ou contradição), ritmo acelerado, frases curtas. CTA pede compartilhamento.",
  autoridade:
    "Tom AUTORIDADE: postura especialista, dado/argumento sólido, vocabulário preciso. CTA convida ao salvamento ou comentário técnico.",
  alerta:
    "Tom ALERTA: urgência real, risco/consequência clara, sem alarmismo barato. CTA pede atenção imediata.",
  oportunidade:
    "Tom OPORTUNIDADE: ganho concreto, antes-depois, abertura de janela. CTA pede ação para aproveitar agora.",
  direto:
    "Tom DIRETO: zero rodeio, frase nominal, verbo no imperativo. CTA curto e decisivo.",
};

const TOOL_DRAFT = {
  name: "generate_title_draft",
  description:
    "Gera um rascunho estruturado em 5 blocos (hook, contexto, desenvolvimento, insight, cta) para um título específico.",
  parameters: {
    type: "object",
    properties: {
      titulo: { type: "string" },
      estilo: {
        type: "string",
        enum: ["viral", "autoridade", "alerta", "oportunidade", "direto"],
      },
      rascunho: {
        type: "object",
        properties: {
          hook: { type: "string", description: "Primeira frase forte (1 linha)" },
          contexto: { type: "string", description: "Contexto resumido (2-3 frases)" },
          desenvolvimento: {
            type: "string",
            description: "Insights principais, escaneável (3-5 frases ou bullets)",
          },
          insight: {
            type: "string",
            description: "Insight final / quebra de padrão (1-2 frases)",
          },
          cta: { type: "string", description: "Call to action (1 frase)" },
        },
        required: ["hook", "contexto", "desenvolvimento", "insight", "cta"],
      },
      post_completo: {
        type: "string",
        description:
          "Versão final pronta para colar no Instagram (juntando os 5 blocos com quebras + 3-5 hashtags).",
      },
    },
    required: ["titulo", "estilo", "rascunho", "post_completo"],
  },
} as const;

interface ReqBody {
  trend_id: string;
  titulo: string;
  estilo: "viral" | "autoridade" | "alerta" | "oportunidade" | "direto";
  template?: "educar" | "inspirar" | "entreter" | "convencer" | "anunciar";
  idioma?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: ReqBody;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!body.trend_id || !body.titulo || !body.estilo) {
    return new Response(
      JSON.stringify({ error: "Missing trend_id, titulo or estilo" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
  if (!STYLE_PLAYBOOKS[body.estilo]) {
    return new Response(JSON.stringify({ error: "Invalid estilo" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userRes, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userRes?.user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const userId = userRes.user.id;

  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: trend, error: trendErr } = await admin
    .from("trend_items")
    .select("id, user_id, analysis_payload")
    .eq("id", body.trend_id)
    .maybeSingle();

  if (trendErr || !trend || trend.user_id !== userId) {
    return new Response(JSON.stringify({ error: "Trend not found" }), {
      status: 404,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const payload = (trend.analysis_payload ?? {}) as {
    extracted?: Record<string, unknown>;
    analysis?: Record<string, unknown>;
  };
  const extracted = payload.extracted ?? {};
  const analysis = payload.analysis ?? {};

  const lang = body.idioma === "auto" || !body.idioma ? "português" : body.idioma;
  const tplHint = body.template
    ? `Template de fundo: "${body.template}" (use como direção secundária).`
    : "";

  try {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), 25_000);
    const res = await fetch(AI_GATEWAY, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${GEMINI_API_KEY || LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: `Você é um copywriter sênior de Instagram em ${lang}. Reescreva sempre — nunca copie literal. Frases curtas, escaneáveis, com gatilho emocional coerente com o estilo solicitado.`,
          },
          {
            role: "user",
            content: `TÍTULO ESCOLHIDO: "${body.titulo}"
ESTILO: "${body.estilo}". Direção obrigatória: ${STYLE_PLAYBOOKS[body.estilo]}
${tplHint}

Contexto da notícia (extração):
${JSON.stringify(extracted, null, 2)}

Análise estratégica:
${JSON.stringify(analysis, null, 2)}

Gere o rascunho em 5 blocos curtos (hook, contexto, desenvolvimento, insight, cta) e também o "post_completo" pronto para colar no Instagram (800-1500 chars com 3-5 hashtags).`,
          },
        ],
        tools: [{ type: "function", function: TOOL_DRAFT }],
        tool_choice: { type: "function", function: { name: TOOL_DRAFT.name } },
      }),
    });
    clearTimeout(id);

    if (res.status === 429) {
      return new Response(
        JSON.stringify({ code: "RATE_LIMIT", message: "Muitas requisições. Aguarde." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (res.status === 402) {
      return new Response(
        JSON.stringify({ code: "PAYMENT_REQUIRED", message: "Créditos de IA esgotados." }),
        { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (!res.ok) {
      return new Response(JSON.stringify({ code: "AI_ERROR", message: "Falha na IA." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await res.json();
    const call = data?.choices?.[0]?.message?.tool_calls?.[0];
    if (!call?.function?.arguments) {
      return new Response(JSON.stringify({ code: "AI_FORMAT", message: "Resposta inválida." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const draft = JSON.parse(call.function.arguments);

    return new Response(JSON.stringify({ draft }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = (err as Error).message ?? "unknown";
    console.error("generate-title-draft error:", msg);
    const code = msg.includes("aborted") ? "TIMEOUT" : "INTERNAL";
    return new Response(JSON.stringify({ code, message: "Erro ao gerar rascunho." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
