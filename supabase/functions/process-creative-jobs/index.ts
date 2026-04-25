import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PROVIDERS = ["openai", "stability", "replicate"];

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

    // 1. CIRCUIT BREAKER CHECK
    const { data: healthyProviders } = await supabase
      .from("ai_provider_health")
      .select("provider_name")
      .or(`cooldown_until.is.null,cooldown_until.lt.${new Date().toISOString()}`);
    
    const activeProviders = healthyProviders?.map(p => p.provider_name) || [];

    // 2. CLAIM JOBS (SKIP LOCKED)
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

    // 3. HEALTH LOGGING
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
  // Tentar apenas provedores saudáveis
  const providersToTry = PROVIDERS.filter(p => healthyProviders.includes(p));
  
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
      
      await supabase.from("creative_jobs").update({
        status: "completed",
        provider,
        image_url: imageUrl,
        completed_at: new Date().toISOString()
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
      // Track error for Circuit Breaker
      await supabase.rpc('track_provider_error_v2', {
        p_provider: provider,
        p_error_msg: error.message
      });
    }
  }

  return { jobId: job.id, success: false, reason: 'all_providers_failed' };
}



async function processJob(supabase: any, job: any) {
  await supabase
    .from("creative_jobs")
    .update({
      status: "processing",
      started_at: new Date().toISOString(),
      attempts: job.attempts + 1,
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id);

  for (const provider of PROVIDERS) {
    try {
      await logJob(supabase, job.id, provider, "started", "Tentando provider.");

      const imageUrl = await generateImageWithProvider(provider, job);

      await supabase
        .from("creative_jobs")
        .update({
          status: "completed",
          provider,
          image_url: imageUrl,
          completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id);

      await logJob(supabase, job.id, provider, "success", "Imagem gerada com sucesso.");

      await refreshBatchStatus(supabase, job.batch_id);

      return {
        jobId: job.id,
        success: true,
        provider,
        imageUrl,
      };
    } catch (error) {
      await logJob(
        supabase,
        job.id,
        provider,
        "failed",
        String(error.message || error)
      );
    }
  }

  const nextStatus = job.attempts + 1 >= job.max_attempts ? "failed" : "retry";

  await supabase
    .from("creative_jobs")
    .update({
      status: nextStatus,
      error_message: "Todos os providers falharam.",
      updated_at: new Date().toISOString(),
    })
    .eq("id", job.id);

  await refreshBatchStatus(supabase, job.batch_id);

  return {
    jobId: job.id,
    success: false,
    status: nextStatus,
  };
}

async function generateImageWithProvider(provider: string, job: any) {
  if (provider === "openai") {
    return await generateWithOpenAI(job);
  }

  if (provider === "stability") {
    return await generateWithStability(job);
  }

  if (provider === "replicate") {
    return await generateWithReplicate(job);
  }

  throw new Error("Provider desconhecido.");
}

async function generateWithOpenAI(job: any) {
  const apiKey = Deno.env.get("OPENAI_API_KEY");

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY ausente.");
  }

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "dall-e-3", // Corrigido de "gpt-image-1"
      prompt: buildFinalPrompt(job),
      size: "1024x1024",
    }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "Erro OpenAI.");
  }

  if (data.data?.[0]?.url) {
    return data.data[0].url;
  }

  if (data.data?.[0]?.b64_json) {
    return `data:image/png;base64,${data.data[0].b64_json}`;
  }

  throw new Error("OpenAI não retornou imagem.");
}

async function generateWithStability(job: any) {
  const apiKey = Deno.env.get("STABILITY_API_KEY");

  if (!apiKey) {
    throw new Error("STABILITY_API_KEY ausente.");
  }

  const response = await fetch(
    "https://api.stability.ai/v2beta/stable-image/generate/core",
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Accept": "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: buildFinalPrompt(job),
        aspect_ratio: "1:1",
        output_format: "png",
      }),
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || "Erro Stability.");
  }

  if (!data.image) {
    throw new Error("Stability não retornou imagem.");
  }

  return `data:image/png;base64,${data.image}`;
}

async function generateWithReplicate(job: any) {
  const apiKey = Deno.env.get("REPLICATE_API_TOKEN");

  if (!apiKey) {
    throw new Error("REPLICATE_API_TOKEN ausente.");
  }

  const response = await fetch("https://api.replicate.com/v1/predictions", {
    method: "POST",
    headers: {
      "Authorization": `Token ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      version: "black-forest-labs/flux-schnell",
      input: {
        prompt: buildFinalPrompt(job),
        aspect_ratio: "1:1",
        output_format: "png",
      },
    }),
  });

  const prediction = await response.json();

  if (!response.ok) {
    throw new Error(prediction.detail || "Erro Replicate.");
  }

  const getUrl = prediction.urls?.get;

  if (!getUrl) {
    throw new Error("Replicate não retornou URL de consulta.");
  }

  for (let i = 0; i < 20; i++) {
    await sleep(2000);

    const poll = await fetch(getUrl, {
      headers: {
        "Authorization": `Token ${apiKey}`,
      },
    });

    const pollData = await poll.json();

    if (pollData.status === "succeeded") {
      if (Array.isArray(pollData.output)) return pollData.output[0];
      return pollData.output;
    }

    if (pollData.status === "failed" || pollData.status === "canceled") {
      throw new Error("Replicate falhou.");
    }
  }

  throw new Error("Timeout Replicate.");
}

function buildFinalPrompt(job: any) {
  return `
${job.prompt}

Variação específica:
${job.variation || "Sem variação específica"}

Regras obrigatórias:
- Criativo para Instagram Feed 1:1
- Texto em português do Brasil
- Alta legibilidade
- Aparência profissional
- Sem lorem ipsum
- Sem watermark
- Manter identidade visual consistente
`.trim();
}

async function logJob(
  supabase: any,
  jobId: string,
  provider: string,
  status: string,
  message: string
) {
  await supabase.from("creative_job_logs").insert({
    job_id: jobId,
    provider,
    status,
    message,
  });
}

async function refreshBatchStatus(supabase: any, batchId: string) {
  const { data: jobs } = await supabase
    .from("creative_jobs")
    .select("status")
    .eq("batch_id", batchId);

  const total = jobs?.length || 0;
  const completed = jobs?.filter((j: any) => j.status === "completed").length || 0;
  const failed = jobs?.filter((j: any) => j.status === "failed").length || 0;

  let status = "processing";

  if (completed + failed >= total) {
    status = failed === total ? "failed" : "completed";
  }

  await supabase
    .from("creative_batches")
    .update({
      completed_jobs: completed,
      failed_jobs: failed,
      status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", batchId);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
