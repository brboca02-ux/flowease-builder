import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "unauthenticated" }), {
        status: 401,
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const { current_copy, category, format, title, seed, block_type } = await req.json();

    const system = block_type 
      ? `Você é um copywriter especialista. Regenerar APENAS o bloco de ${block_type} de um anúncio ${format}.
         Mantenha o tom e a oferta. Responda APENAS com JSON: {"content": "..."}`
      : `Você é um copywriter especialista em anúncios de alta conversão.
         Sua tarefa é REGENERAR uma copy de anúncio para o formato ${format}.
         Mantenha o contexto e a oferta, mas mude o gancho (hook) e a estrutura para ser mais impactante.
         Use emojis moderadamente. Inclua um CTA forte no final.
         Responda APENAS com JSON puro: {"copy": "..."}`;

    const user = block_type
      ? `Conteúdo atual do bloco: "${current_copy}"
         Categoria: ${category}
         Título: ${title}`
      : `Copy atual: "${current_copy}"
         Categoria: ${category}
         Título sugerido: ${title}
         Variante sugerida (seed): ${seed}`;

    const bodyPayload = {
      model: GEMINI_API_KEY ? "gemini-2.0-flash" : "google/gemini-2.0-flash",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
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
      }
    );

    if (aiRes.status === 429) {
      return new Response(
        JSON.stringify({
          error: "rate_limited",
          message: "A IA atingiu o limite temporário. Geramos uma versão local para você continuar.",
          retryAfterSeconds: 60,
          providerStatus: "rate_limited",
          fallbackAvailable: true
        }),
        { status: 429, headers: { ...CORS, "Content-Type": "application/json" } }
      );
    }

    if (aiRes.status === 402) {
      return new Response(
        JSON.stringify({
          error: "payment_required",
          message: "Provedor indisponível por crédito. Usamos geração local temporariamente.",
          providerStatus: "insufficient_credits",
          fallbackAvailable: true
        }),
        { status: 402, headers: { ...CORS, "Content-Type": "application/json" } }
      );
    }

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => "");
      console.error("AI Gateway error", aiRes.status, errText);
      return new Response(
        JSON.stringify({
          error: aiRes.status === 402 ? "payment_required" : aiRes.status === 429 ? "rate_limited" : "ai_gateway_error",
          message: aiRes.status === 500 ? "Falha inesperada. Salvamos seu progresso e você pode tentar novamente." : "Erro na comunicação com o provedor de IA.",
          providerStatus: `error_${aiRes.status}`,
          fallbackAvailable: true
        }),
        { status: aiRes.status >= 500 ? 502 : aiRes.status, headers: { ...CORS, "Content-Type": "application/json" } }
      );
    }

    const aiData = await aiRes.json();
    const parsed = JSON.parse(aiData.choices[0].message.content);

    return new Response(
      JSON.stringify({
        ok: true,
        next: {
          copy: block_type ? undefined : parsed.copy,
          content: block_type ? parsed.content : undefined
        }
      }),
      { headers: { ...CORS, "Content-Type": "application/json" } }
    );

  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
