 async function persistExternalImage(supabase: any, job: any, externalUrl: string): Promise<string> {
   try {
     const res = await fetch(externalUrl);
     if (!res.ok) throw new Error(`Falha ao baixar imagem externa: ${res.status}`);
     const blob = await res.blob();
     const arrayBuffer = await blob.arrayBuffer();
     const uint8Array = new Uint8Array(arrayBuffer);
     const mime = blob.type || "image/png";
     const ext = mime.split("/")[1] || "png";
 
     const path = `${job.user_id}/${job.batch_id}/${job.id}.${ext}`;
     const { error: upErr } = await supabase.storage
       .from("acelera-creatives")
       .upload(path, uint8Array, { contentType: mime, upsert: true });
     
     if (upErr) throw upErr;
 
     const { data: pub } = supabase.storage.from("acelera-creatives").getPublicUrl(path);
     return pub.publicUrl;
   } catch (err) {
     console.error("[persist-external-error]", err);
     return externalUrl; // Fallback para a URL original se falhar a persistência
   }
 }
 
 async function persistBase64Image(supabase: any, job: any, base64Data: string): Promise<string> {
   try {
     const commaIdx = base64Data.indexOf(",");
     const meta = base64Data.slice(5, commaIdx);
     const base64 = base64Data.slice(commaIdx + 1);
     const mime = meta.split(";")[0] || "image/png";
     const ext = mime.split("/")[1] || "png";
 
     const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
 
     const path = `${job.user_id}/${job.batch_id}/${job.id}.${ext}`;
     const { error: upErr } = await supabase.storage
       .from("acelera-creatives")
       .upload(path, bin, { contentType: mime, upsert: true });
     
     if (upErr) throw upErr;
 
     const { data: pub } = supabase.storage.from("acelera-creatives").getPublicUrl(path);
     return pub.publicUrl;
   } catch (err) {
     console.error("[persist-base64-error]", err);
     return base64Data;
   }
 }
 
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { buildFounderNativePrompt } from "../_shared/founder-native-prompt.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Lovable-only por design — geração de imagens nativa via DeterministicRenderer.
const PROVIDERS = ["lovable", "openai"];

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

    // 2. CLAIM JOBS: Pegar até 10 jobs por vez para processamento paralelo
    const { data: jobIds, error: claimError } = await supabase.rpc('claim_creative_jobs', {
      p_limit: 10
    });

    if (claimError) throw claimError;
    if (!jobIds || jobIds.length === 0) {
      return new Response(JSON.stringify({ success: true, processed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. BUSCAR DETALHES E TEMPLATES
    const { data: jobs } = await supabase
      .from("creative_jobs")
      .select("*")
      .in("id", jobIds.map((j: any) => j.job_id));

    if (!jobs || jobs.length === 0) {
      return new Response(JSON.stringify({ success: true, processed: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 4. RESOLVER TEMPLATES: Diferenciar entre UUIDs do banco e IDs dinâmicos (tpl-*)
    const templateIds = jobs.map(j => j.layout_spec?.template_id).filter(Boolean);
    const uuidTemplateIds = templateIds.filter(id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

    const { data: templates } = await supabase
      .from("creative_templates")
      .select("id, slug, format")
      .in("id", uuidTemplateIds);
    
    const templateMap = Object.fromEntries(templates?.map(t => [t.id, t]) || []);

    // 5. PROCESSAMENTO PARALELO (Max 5 concorrentes para não estourar rate limit de APIs)
    const results = [];
     const concurrencyLimit = 5; // Aumentado para 5 para acelerar o processamento conforme feedback de lentidão
    const chunks = [];
    for (let i = 0; i < jobs.length; i += concurrencyLimit) {
      chunks.push(jobs.slice(i, i + concurrencyLimit));
    }

    for (const chunk of chunks) {
      const chunkResults = await Promise.all(
        chunk.map(async (job) => {
          const rawId = job.layout_spec?.template_id;
          let template = templateMap[rawId];
          
          // Fallback para templates dinâmicos tpl-*
          if (!template && rawId?.startsWith('tpl-')) {
            const parts = rawId.split('-');
            const kind = parts[1];
            
            // Todos os templates dinâmicos tpl-* agora seguem o estilo nativo de fundador
            // conforme solicitado pelo usuário para autoridade e credibilidade.
            template = {
              id: rawId,
              slug: rawId,
              format: rawId.includes('tweet') ? "Tweet Style" : "Founder Native Style"
            };
          }

          return await processJobWithCircuitBreaker(supabase, job, activeProviders, template);
        })
      );
      results.push(...chunkResults);
    }

    const executionTime = Date.now() - startTime;

    // 3. OBSERVABILIDADE: Log de performance e saúde
    await supabase.from("system_health_logs").insert({
      module: 'worker',
      check_type: 'job_processing',
      status: 'success',
      message: `Processados ${results.length} jobs com Circuit Breaker ativo.`,
      metadata: { results, activeProviders, execution_time_ms: executionTime }
    });

    // 5. RE-TRIGGER: Se processamos o limite, provavelmente há mais na fila
    let moreInQueue = results.length >= 10;
    if (moreInQueue) {
      console.log("[worker] Mais jobs na fila, disparando re-trigger assíncrono...");
      // Disparo fire-and-forget
      fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/process-creative-jobs`, {
        method: 'POST',
        headers: { 
          'Authorization': `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
          'Content-Type': 'application/json'
        }
      }).catch(err => console.error("[worker-retrigger-error]", err));
    }

    return new Response(
      JSON.stringify({ success: true, processed: results.length, moreInQueue, results }),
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

async function processJobWithCircuitBreaker(supabase: any, job: any, healthyProviders: string[], template?: any) {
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
  
   // 3. DETERMINISTIC RENDERER CHECK (Founder Native / Tweet Style)
   // Fluxos separados: Founder Native/Tweet Style geram apenas texto/metadados para o DeterministicRenderer.
   // Outros formatos visuais usam Lovable Image/Nano Banana.
   const isDeterministicFormat = template?.format === "Founder Native Style" || 
                                 template?.format === "Tweet Style" ||
                                 template?.slug === "tpl-tweet-print" || 
                                 template?.slug === "tpl-founder-native" || 
                                 template?.slug === "tpl-whatsapp-proof" || 
                                 template?.slug === "tpl-linkedin-authority";
   
   if (isDeterministicFormat) {
    try {
       const finalPrompt = job.prompt;
       const promptHash = await recordPromptVersion(supabase, job, finalPrompt);
       const originalPrompt = job.layout_spec?.original_prompt || finalPrompt;
      
      console.log(`[deterministic] Processando job ${job.id} com prompt hash ${promptHash}`);

       const resultContent = await generateDeterministicContent(supabase, job, template, finalPrompt);
       
        // 1. CHECAGEM ESTRUTURAL (Auditoria de Campos Críticos)
        const requiredFields = ["headline", "quote", "highlight", "body"];
        const missingFields = requiredFields.filter(f => !resultContent[f] || String(resultContent[f]).trim().length < 2);
       const structuralCheckPassed = missingFields.length === 0;

       // RENDER HASH: SHA-256 truncado dos campos finais (auditoria de saída)
       const renderInput = `${resultContent.headline || ''}|${resultContent.quote || ''}|${resultContent.highlight || ''}|${resultContent.body || ''}|${template?.slug || ''}`;
       const renderBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(renderInput));
       const renderHash = Array.from(new Uint8Array(renderBuf))
         .map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 12).toUpperCase();

       // Injetar hashes no conteúdo para que o Renderer possa exibir e auditar
       if (typeof resultContent === 'object' && resultContent !== null) {
         resultContent.prompt_hash = promptHash;
         resultContent.render_hash = renderHash;
         resultContent.structural_check = structuralCheckPassed ? "passed" : `missing_${missingFields.join('_')}`;
       }
       
        // Tracking uso de IA (explicitamente passando user_id do job)
        await supabase.rpc('track_ai_usage', {
          p_provider: 'lovable',
          p_model: 'google/gemini-2.5-flash',
          p_success: true,
          p_user_id: job.user_id
        });

       const { error: updateError } = await supabase.from("creative_jobs").update({
         status: "completed",
         provider: "deterministic-renderer",
         result_content: resultContent,
         completed_at: new Date().toISOString(),
         error_message: null,
         prompt_hash: promptHash,
         layout_spec: {
           ...(job.layout_spec || {}),
           original_prompt: originalPrompt,
           final_sent_prompt: finalPrompt,
           prompt_hash: promptHash,
           render_hash: renderHash,
           structural_check_passed: structuralCheckPassed,
           missing_fields: missingFields
         }
       }).eq("id", job.id);

       if (updateError) throw updateError;

        // REMOVIDO: Geração de imagem via Nano Banana para formatos determinísticos.
        // O DeterministicRenderer agora deve ser o único responsável pela exibição visual destes formatos.

      return { jobId: job.id, success: true, provider: "deterministic-renderer" };
    } catch (error) {
      console.error(`[deterministic-fail] ${error.message}`);
      
      // SEM FALLBACK: a spec exige que falhas da IA Lovable bloqueiem o completed.
      await supabase.rpc('track_ai_usage', {
        p_provider: 'lovable',
        p_model: 'google/gemini-2.5-flash',
        p_success: false,
        p_error_msg: error.message,
        p_user_id: job.user_id
      });

      const { error: updateError } = await supabase.from("creative_jobs").update({
        status: "failed",
        provider: "deterministic-renderer",
        result_content: null,
        error_code: "ai_fallback_blocked",
        error_message: "Geração bloqueada: IA Lovable indisponível. Tente novamente em instantes."
      }).eq("id", job.id);

      if (updateError) throw updateError;
      
      return { jobId: job.id, success: false, provider: "deterministic-renderer", reason: "ai_fallback_blocked" };
    }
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
       const finalPrompt = buildFinalPrompt(job);
       let imageUrl = await generateImageWithProvider(provider, job, finalPrompt);
       
       // Sanitizar URL da imagem para evitar placeholders genéricos
       if (!imageUrl || imageUrl.includes('placeholder')) {
          throw new Error("O provedor retornou uma imagem inválida ou placeholder.");
       }
 
       // PERSISTÊNCIA: Se a imagem for externa ou base64, salvar no Supabase Storage
       if (imageUrl.startsWith('http') && !imageUrl.includes('supabase.co')) {
         console.log(`[storage] Persistindo imagem externa de ${provider}...`);
         imageUrl = await persistExternalImage(supabase, job, imageUrl);
       } else if (imageUrl.startsWith('data:image/')) {
         console.log(`[storage] Persistindo imagem base64 de ${provider}...`);
         imageUrl = await persistBase64Image(supabase, job, imageUrl);
       }
 
       // Tracking sucesso de imagem (explicitamente passando user_id do job)
       await supabase.rpc('track_ai_usage', {
         p_provider: provider,
         p_model: 'image-gen',
         p_success: true,
         p_user_id: job.user_id
       });
 
       const { error: updateError } = await supabase.from("creative_jobs").update({
         status: "completed",
         provider,
         image_url: imageUrl,
         completed_at: new Date().toISOString(),
         error_message: null, // Limpar erros anteriores em caso de sucesso no retry
         layout_spec: {
           ...(job.layout_spec || {}),
           final_sent_prompt: finalPrompt
         }
       }).eq("id", job.id);
 
       if (updateError) throw updateError;
 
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
       // Tracking falha de imagem (explicitamente passando user_id do job)
       await supabase.rpc('track_ai_usage', {
         p_provider: provider,
         p_model: 'image-gen',
         p_success: false,
         p_error_msg: error.message,
         p_user_id: job.user_id
       });
     }
   }
async function generateDeterministicContent(supabase: any, job: any, template: any, finalPrompt?: string) {
  const { data: profile } = await supabase
    .from("user_content_profile")
    .select("company_name, niche, communication_tone")
    .eq("user_id", job.user_id)
    .maybeSingle();

  const isTweet = template?.format === "Tweet Style";
  const brandName = profile?.company_name || "Infinda Digital";
  const handle = profile?.company_name ? ("@" + profile.company_name.toLowerCase().replace(/\s+/g, '')) : "@infindadigital";
  const promptToUse = finalPrompt || job.prompt;

  const { system, user: userPrompt } = buildFounderNativePrompt({
    brandName,
    handle,
    niche: profile?.niche || "Autoridade Digital",
    promptToUse,
    templateSlug: template?.slug
  });

  const geminiKey = Deno.env.get("GEMINI_API_KEY");
   const lovableKey = Deno.env.get("LOVABLE_API_KEY");
   
   const tryIA = async (key: string, url: string, model: string) => {
     const res = await fetch(url, {
       method: "POST",
       headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
       body: JSON.stringify({
         model: model,
         messages: [
           { role: "system", content: system },
           { role: "user", content: `Gere o post: ${promptToUse}` }
         ],
         response_format: { type: "json_object" }
       }),
     });
     if (!res.ok) throw new Error(await res.text());
     return await res.json();
   };
 
    let data;
    // 1. Prioridade para Lovable Gateway conforme solicitado ("IA Nativa Lovable como principal")
    try {
      if (lovableKey) {
        console.log("[deterministic] Tentando Lovable Gateway (Nativa)...");
         console.info(`[deterministic] Utilizando Modelo Primário: google/gemini-2.5-flash`);
           data = await tryIA(lovableKey, "https://ai.gateway.lovable.dev/v1/chat/completions", "google/gemini-2.5-flash");
      } else {
        throw new Error("No Lovable Key");
      }
    } catch (err) {
       console.warn(`[deterministic] Lovable Gateway falhou: ${err.message}, tentando Gemini Direto...`);
      if (geminiKey) {
         console.info(`[deterministic] Fallback para Modelo: gemini-2.5-flash`);
         data = await tryIA(geminiKey, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", "gemini-2.5-flash");
      } else {
        throw err;
      }
    }
  let rawContent = data.choices[0].message.content;
  
  // Limpar possíveis markdown code blocks
  rawContent = rawContent.replace(/```json\n?/, '').replace(/\n?```/, '').trim();
  
   try {
     const content = JSON.parse(rawContent);
     // Normalização de campos para garantir compatibilidade com o Renderer
     return {
       name: content.name || brandName,
       handle: content.handle || handle,
       headline: content.headline || "",
       quote: content.quote || "",
       highlight: content.highlight || "ERRADO",
       body: content.body || "",
       type: "deterministic",
       template_slug: template?.slug
     };
   } catch (e) {
    console.error("Erro ao parsear JSON da IA:", rawContent);
    // Fallback básico se o JSON falhar
    return {
      name: profile?.company_name || "Founder",
      handle: "@founder",
      content: rawContent.slice(0, 280),
      type: "deterministic",
      template_slug: template?.slug
    };
  }
}


  // 5. SE CHEGOU AQUI, TUDO FALHOU (AI Providers Loop Finished)
  const { error: failError } = await supabase.from("creative_jobs").update({
    status: 'failed',
    error_message: 'Todos os provedores de IA falharam ou retornaram erro técnico.'
  }).eq('id', job.id);

  if (failError) console.error(`[final-fail-update-error] ${failError.message}`);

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
  return await generateImageViaLovableAI(job, buildFinalPrompt(job));
}

function buildImagePromptFromContent(content: any, template: any): string {
  const headline = content?.headline || "";
  const quote = content?.quote || "";
  const body = content?.body || "";
  const handle = content?.handle || "@founder";
  const isTweet = template?.format === "Tweet Style";

  return [
    isTweet
      ? `Crie a imagem de um print autêntico de um post no Twitter/X, formato quadrado 1:1, fundo escuro elegante.`
      : `Crie a imagem de um post nativo de Instagram estilo "founder native", formato quadrado 1:1, fundo escuro premium minimalista, tipografia editorial.`,
    ``,
    `TEXTOS OBRIGATÓRIOS NA IMAGEM (renderizar literalmente, em Português do Brasil, sem placeholders):`,
    `• Handle do autor: "${handle}"`,
    headline ? `• Título em CAIXA ALTA: "${headline}"` : "",
    quote ? `• Citação entre aspas: "${quote}"` : "",
    body ? `• Parágrafo curto: "${body}"` : "",
    ``,
    `Estilo: alto contraste, hierarquia tipográfica clara, espaçamento generoso, autoridade. Sem watermarks. Texto NÍTIDO e LEGÍVEL.`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Gera uma imagem via Lovable AI (Nano Banana) e faz upload no bucket
 * `acelera-creatives`, retornando a URL pública persistida.
 */
async function generateImageViaLovableAI(job: any, prompt: string): Promise<string> {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  if (!lovableKey) throw new Error("LOVABLE_API_KEY ausente.");

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${lovableKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-image",
      messages: [{ role: "user", content: prompt }],
      modalities: ["image", "text"],
    }),
  });

  if (!res.ok) {
    const txt = await res.text();
    if (res.status === 429) throw new Error("Rate limit Lovable AI. Tente em instantes.");
    if (res.status === 402) throw new Error("Créditos Lovable AI esgotados.");
    throw new Error(`Lovable AI erro ${res.status}: ${txt.slice(0, 200)}`);
  }

  const data = await res.json();
  const dataUrl: string | undefined = data?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!dataUrl || !dataUrl.startsWith("data:image/")) {
    throw new Error("Lovable AI não retornou imagem válida.");
  }

  // data:image/png;base64,XXXX
  const commaIdx = dataUrl.indexOf(",");
  const meta = dataUrl.slice(5, commaIdx);
  const base64 = dataUrl.slice(commaIdx + 1);
  const mime = meta.split(";")[0] || "image/png";
  const ext = mime.split("/")[1] || "png";

  const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const path = `${job.user_id}/${job.batch_id}/${job.id}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from("acelera-creatives")
    .upload(path, bin, { contentType: mime, upsert: true });
  if (upErr) throw new Error(`Upload falhou: ${upErr.message}`);

  const { data: pub } = supabase.storage.from("acelera-creatives").getPublicUrl(path);
  if (!pub?.publicUrl) throw new Error("URL pública indisponível.");
  return pub.publicUrl;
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

/**
 * Gera um hash SHA-256 (substring) para conferência de integridade.
 * Implementação nativa usando Web Crypto API (disponível no Deno).
 */
async function getPromptHash(text: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
   return hashHex.substring(0, 12).toUpperCase();
 }
 
 async function recordPromptVersion(supabase: any, job: any, prompt: string) {
   const promptHash = await getPromptHash(prompt);
   
   // Verificar se já existe esta versão para este batch
   const { data: existing } = await supabase
     .from("creative_prompt_versions")
     .select("id")
     .eq("batch_id", job.batch_id)
     .eq("prompt_hash", promptHash)
     .maybeSingle();
     
   if (!existing) {
     await supabase.from("creative_prompt_versions").insert({
       batch_id: job.batch_id,
       user_id: job.user_id,
       prompt_text: prompt,
       prompt_hash: promptHash,
       version_label: `v${new Date().getTime().toString().slice(-6)}`,
       metadata: { source: 'worker_audit' }
     });
   }
   return promptHash;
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
