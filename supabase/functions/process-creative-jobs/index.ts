import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PROVIDERS = ["lovable", "openai", "stability", "replicate"];

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();
  
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1. CIRCUIT BREAKER CHECK: Filtrar apenas provedores que não estão em cooldown
    const { data: healthyProviders } = await supabase
      .from("ai_provider_health")
      .select("provider_name")
      .or(`cooldown_until.is.null,cooldown_until.lt.${new Date().toISOString()}`);
    
    const activeProviders = healthyProviders?.map(p => p.provider_name) || [];

    // 2. CLAIM JOBS (SKIP LOCKED): Garante claim atômico e evita concorrência
    // Adicionado filtro de deadline para limpar jobs travados automaticamente
    const { data: jobIds, error: claimError } = await supabase.rpc('claim_creative_jobs', {
      p_user_id: null,
      p_limit: 5
    });

    if (claimError) throw claimError;
    if (!jobIds || jobIds.length === 0) {
      return new Response(JSON.stringify({ success: true, processed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. BUSCAR DETALHES E VALIDAR TIMEOUT
    const { data: jobs } = await supabase
      .from("creative_jobs")
      .select("*")
      .in("id", jobIds.map((j: any) => j.job_id));


    const results = [];
    for (const job of jobs || []) {
      const result = await processJobWithCircuitBreaker(supabase, job, activeProviders);
      results.push(result);
    }

    const executionTime = Date.now() - startTime;

    // 3. OBSERVABILIDADE: Log de performance e saúde
    await supabase.from("system_health_logs").insert({
      module: 'worker',
      stage: 'job_processing',
      event_type: 'success',
      execution_time_ms: executionTime,
      message: `Processados ${results.length} jobs com Circuit Breaker ativo.`,
      metadata: { results, activeProviders }
    });

    return new Response(
      JSON.stringify({ success: true, processed: results.length, results }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error(`[worker-error] ${error.message}`);
    return new Response(
      JSON.stringify({ success: false, error: String(error.message || error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

async function processJobWithCircuitBreaker(supabase: any, job: any, healthyProviders: string[]) {
  // 1. HARD TIMEOUT CHECK: Se passou da deadline, abortar imediatamente
  if (job.deadline_at && new Date(job.deadline_at) < new Date()) {
    await supabase.from("creative_jobs").update({
      status: 'failed',
      error_message: 'Job cancelado por timeout (Deadline Exceeded).'
    }).eq('id', job.id);
    return { jobId: job.id, success: false, reason: 'timeout' };
  }

  // 2. CIRCUIT BREAKER FILTER
  // Tentar Lovable primeiro se estiver saudável, senão usar os outros
  let providersToTry = PROVIDERS.filter(p => healthyProviders.includes(p));
  
  // Se Lovable não estiver na lista de saudáveis (por cooldown), mas for o único nativo,
  // vamos permitir uma tentativa se não houver NENHUM outro provedor ativo para evitar o erro de bloqueio total
  if (providersToTry.length === 0 && healthyProviders.length === 0) {
     // Fallback de emergência: tentar o nativo Lovable mesmo se marcado com erro
     // para evitar o erro visual "Circuit Breaker Tripped" se for apenas um erro transiente de DNS/Gateway
     providersToTry = ["lovable"];
  }
  
  if (providersToTry.length === 0) {
    await supabase.from("creative_jobs").update({
      status: 'failed',
      error_message: 'Nenhum provedor de IA disponível (Circuit Breaker Tripped).'
    }).eq('id', job.id);
    return { jobId: job.id, success: false, reason: 'circuit_breaker' };
  }

  for (const provider of providersToTry) {
    try {
      const imageUrl = await generateImageWithProvider(provider, job);
      
      // Sanitizar URL da imagem para evitar placeholders genéricos
      if (!imageUrl || imageUrl.includes('placeholder')) {
         throw new Error("O provedor retornou uma imagem inválida ou placeholder.");
      }

      await supabase.from("creative_jobs").update({
        status: "completed",
        provider,
        image_url: imageUrl,
        completed_at: new Date().toISOString(),
        error_message: null // Limpar erros anteriores em caso de sucesso no retry
      }).eq("id", job.id);

      // Event Sourcing
      await supabase.from("creative_system_events").insert({
        event_type: 'job_completed',
        aggregate_id: job.batch_id,
        user_id: job.user_id,
        payload: { job_id: job.id, provider }
      });

      return { jobId: job.id, success: true, provider };
    } catch (error) {
      console.error(`[provider-fail] ${provider}: ${error.message}`);
      await supabase.rpc('track_provider_error_v2', {
        p_provider: provider,
        p_error_msg: error.message
      });
    }
  }

  return { jobId: job.id, success: false, reason: 'all_providers_failed' };
}


async function generateImageWithProvider(provider: string, job: any) {
  if (provider === "lovable") return await generateWithLovable(job);
  if (provider === "openai") return await generateWithOpenAI(job);
  if (provider === "stability") return await generateWithStability(job);
  if (provider === "replicate") return await generateWithReplicate(job);
  throw new Error("Provider desconhecido.");
}

async function generateWithLovable(job: any) {
  // O motor Lovable AI Gateway para imagens em Edge Functions utiliza o endpoint do projeto
  const projectRef = Deno.env.get("SUPABASE_URL")?.split("//")[1]?.split(".")[0];
  if (!projectRef) throw new Error("Não foi possível detectar o project_ref.");

  const response = await fetch(`https://${projectRef}.supabase.co/functions/v1/ai-gateway`, {
    method: "POST",
    headers: { 
      "Authorization": `Bearer ${Deno.env.get("SUPABASE_ANON_KEY")}`, 
      "Content-Type": "application/json" 
    },
    body: JSON.stringify({
      action: "generate_image",
      model: "google/gemini-3-pro-image-preview",
      prompt: buildFinalPrompt(job),
      size: "1024x1024"
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Erro Lovable AI (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  return data.imageUrl || data.url || data.data?.[0]?.url;
}

async function generateWithOpenAI(job: any) {
  const apiKey = Deno.env.get("OPENAI_API_KEY");
  if (!apiKey) throw new Error("OPENAI_API_KEY ausente.");

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "dall-e-3",
      prompt: buildFinalPrompt(job),
      size: "1024x1024",
    }),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Erro OpenAI.");
  return data.data?.[0]?.url || `data:image/png;base64,${data.data?.[0]?.b64_json}`;
}

async function generateWithStability(job: any) {
  const apiKey = Deno.env.get("STABILITY_API_KEY");
  if (!apiKey) throw new Error("STABILITY_API_KEY ausente.");

  const response = await fetch("https://api.stability.ai/v2beta/stable-image/generate/core", {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Accept": "application/json", "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: buildFinalPrompt(job), aspect_ratio: "1:1", output_format: "png" }),
  });

  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "Erro Stability.");
  return `data:image/png;base64,${data.image}`;
}

async function generateWithReplicate(job: any) {
  const apiKey = Deno.env.get("REPLICATE_API_TOKEN");
  if (!apiKey) throw new Error("REPLICATE_API_TOKEN ausente.");

  const response = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: { "Authorization": `Token ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      version: "black-forest-labs/flux-schnell",
      input: { prompt: buildFinalPrompt(job), aspect_ratio: "1:1", output_format: "png" },
    }),
  });

  const prediction = await response.json();
  if (!response.ok) throw new Error(prediction.detail || "Erro Replicate.");
  const getUrl = prediction.urls?.get;
  if (!getUrl) throw new Error("Replicate sem URL de consulta.");

  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 2000));
    const poll = await fetch(getUrl, { headers: { "Authorization": `Token ${apiKey}` } });
    const pollData = await poll.json();
    if (pollData.status === "succeeded") return Array.isArray(pollData.output) ? pollData.output[0] : pollData.output;
    if (pollData.status === "failed") throw new Error("Replicate falhou.");
  }
  throw new Error("Timeout Replicate.");
}

function buildFinalPrompt(job: any) {
  const spec = job.layout_spec || {};
  const config = spec.render_config || {};
  
  let finalPrompt = job.prompt;
  
  if (config.headline || config.cta) {
    finalPrompt += `\n\nCONTEÚDO TEXTUAL OBRIGATÓRIO NA IMAGEM:`;
    if (config.headline) finalPrompt += `\n- Headline (Título principal): "${config.headline}"`;
    if (config.cta) finalPrompt += `\n- CTA (Botão/Chamada): "${config.cta}"`;
    
    finalPrompt += `\n\nINSTRUÇÃO CRÍTICA: Não use espaços reservados como "[Headline]" ou "[CTA]". Escreva exatamente os textos entre aspas acima. Garanta que o texto seja legível, nítido e em Português do Brasil.`;
  }

  if (job.variation) {
    finalPrompt += `\n\nVARIAÇÃO VISUAL: ${job.variation}`;
  }

  finalPrompt += `\n\nREGRAS TÉCNICAS: Aspect ratio 1:1, estilo profissional, alta resolução, sem marcas d'água.`;

  return finalPrompt.trim();
}
