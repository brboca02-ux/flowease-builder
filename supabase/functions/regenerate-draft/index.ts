// Edge function: regenerate-draft
// Re-roda APENAS a Fase 4 (IA-3 geração) reusando análise cacheada em trend_items.
// Custo: 1 chamada de IA, ~5s. Permite trocar template ou aplicar edições do usuário
// (título/keywords) sem refazer o scraping nem a análise estratégica.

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
const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3-flash-preview";

const TEMPLATE_PLAYBOOKS: Record<string, string> = {
  educar:
    "Estrutura DIDÁTICA: hook de curiosidade → contextualização rápida → 3 pontos numerados explicando o tema → mini-conclusão prática → CTA 'salve esse post'. Linguagem clara, escaneável.",
  inspirar:
    "Estrutura EMOCIONAL: quebra de padrão (frase forte) → analogia ou mini-história → insight transformador → reflexão final → CTA 'marque alguém que precisa ver'. Linguagem motivacional, sem clichês.",
  entreter:
    "Estrutura LEVE: observação engraçada/irônica sobre o tema → 2 ironias ou comparações inesperadas → punchline → CTA 'comenta aí o que achou'. Tom descontraído, frases curtas.",
  convencer:
    "Estrutura PERSUASIVA: dor amplificada (quem não age perde) → agitação do problema → solução com prova/dado → urgência → CTA forte 'comece hoje / clique no link'. Foco em ação imediata.",
  anunciar:
    "Estrutura NOTÍCIA: headline factual (o que aconteceu) → o que mudou → impacto no público → próximo passo prático → CTA 'leia mais / clique para entender'. Tom de breaking news.",
};

const TOOL_GENERATE = {
  name: "generate_drafts",
  description: "Gera 5 títulos otimizados e o rascunho final do post para o template escolhido.",
  parameters: {
    type: "object",
    properties: {
      titulos_gerados: {
        type: "array",
        minItems: 5,
        maxItems: 5,
        items: {
          type: "object",
          properties: {
            estilo: {
              type: "string",
              enum: ["viral", "autoridade", "alerta", "oportunidade", "direto"],
            },
            texto: { type: "string" },
          },
          required: ["estilo", "texto"],
        },
      },
      template_escolhido: {
        type: "string",
        enum: ["educar", "inspirar", "entreter", "convencer", "anunciar"],
      },
      rascunho_post: { type: "string" },
    },
    required: ["titulos_gerados", "template_escolhido", "rascunho_post"],
  },
} as const;

interface RegenerateRequest {
  trend_id: string;
  template: "educar" | "inspirar" | "entreter" | "convencer" | "anunciar";
  edits?: {
    titulo?: string;
    resumo?: string;
    palavras_chave?: string[];
  };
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

  let body: RegenerateRequest;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!body.trend_id || !body.template) {
    return new Response(JSON.stringify({ error: "Missing trend_id or template" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (!TEMPLATE_PLAYBOOKS[body.template]) {
    return new Response(JSON.stringify({ error: "Invalid template" }), {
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
    .select("id, user_id, analysis_payload, source_url")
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
  const extracted = { ...(payload.extracted ?? {}) };
  const analysis = { ...(payload.analysis ?? {}) };
  if (body.edits?.titulo) extracted.titulo = body.edits.titulo;
  if (body.edits?.resumo) extracted.resumo = body.edits.resumo;
  if (body.edits?.palavras_chave) analysis.palavras_chave = body.edits.palavras_chave;

  const lang = body.idioma === "auto" || !body.idioma ? "português" : body.idioma;

  try {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), 25_000);
    const res = await fetch(AI_GATEWAY, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content: `Você é um copywriter sênior de Instagram em ${lang}. Reescreva sempre — nunca copie literal. Use frases curtas, escaneáveis, com gatilhos emocionais coerentes com o template.`,
          },
          {
            role: "user",
            content: `Extração:\n${JSON.stringify(extracted, null, 2)}\n\nAnálise:\n${JSON.stringify(analysis, null, 2)}\n\nTemplate ESCOLHIDO: "${body.template}". Estrutura OBRIGATÓRIA: ${TEMPLATE_PLAYBOOKS[body.template]}\n\nGere 5 títulos (1 por estilo: viral, autoridade, alerta, oportunidade, direto) e o rascunho final completo (800-1500 chars, com hashtags).`,
          },
        ],
        tools: [{ type: "function", function: TOOL_GENERATE }],
        tool_choice: { type: "function", function: { name: TOOL_GENERATE.name } },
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
    const generation = JSON.parse(call.function.arguments);

    // Atualiza cache com nova geração
    await admin
      .from("trend_items")
      .update({
        analysis_payload: { ...payload, extracted, analysis, generation },
        updated_at: new Date().toISOString(),
      })
      .eq("id", trend.id);

    return new Response(JSON.stringify({ generation, extracted, analysis }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    const msg = (err as Error).message ?? "unknown";
    console.error("regenerate-draft error:", msg);
    const code = msg.includes("aborted") ? "TIMEOUT" : "INTERNAL";
    return new Response(JSON.stringify({ code, message: "Erro ao regenerar rascunho." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
