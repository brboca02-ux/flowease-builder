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

    const { item_id, current_copy, category, format, title, seed, block_type, idempotency_key } = await req.json();
    const supabaseClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // 1. Health Check (Circuit Breaker)
    const { data: health } = await supabaseClient
      .from("ai_provider_health")
      .select("status, cooldown_until")
      .eq("provider_name", "lovable-ai-gateway")
      .single();

    if (health && health.status === 'circuit_broken' && health.cooldown_until && new Date(health.cooldown_until) > new Date()) {
       return new Response(
        JSON.stringify({
          error: "circuit_broken",
          message: "IA em manutenção preventiva. Usando motor local.",
          fallbackAvailable: true
        }),
        { status: 402, headers: { ...CORS, "Content-Type": "application/json" } }
      );
    }

    // 2. Claim Job / Idempotency check
    if (item_id && idempotency_key) {
      const { data: item } = await supabaseClient
        .from("human_review_items")
        .select("processing_status, idempotency_key")
        .eq("id", item_id)
        .single();
      
      if (item && item.processing_status === 'completed' && item.idempotency_key === idempotency_key) {
        return new Response(JSON.stringify({ ok: true, cached: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
      }

      await supabaseClient.from("human_review_items").update({ 
        processing_status: 'processing',
        processing_started_at: new Date().toISOString(),
        idempotency_key: idempotency_key
      }).eq("id", item_id);
    }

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
      model: GEMINI_API_KEY ? "google/gemini-2.5-flash" : "google/gemini-2.5-flash",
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

    // Update Health
    await supabaseClient.rpc("update_provider_health", {
      p_name: "lovable-ai-gateway",
      p_status_code: aiRes.status,
      p_is_error: !aiRes.ok
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text().catch(() => "");
      console.error("AI Gateway error", aiRes.status, errText);
      
      if (item_id) {
        await supabaseClient.from("human_review_items").update({ 
          processing_status: 'failed',
          last_job_error: `AI Error ${aiRes.status}: ${errText.slice(0, 100)}`
        }).eq("id", item_id);
      }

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

    if (item_id) {
      await supabaseClient.from("human_review_items").update({ 
        processing_status: 'completed'
      }).eq("id", item_id);
    }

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
