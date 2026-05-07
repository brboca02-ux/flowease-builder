import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Deterministic engine logic for Edge Function (standalone)
const FORMULAS = {
  pas: (data: any) => ({
    hook: `Você sabia que ${data.pain} pode ser resolvido?`,
    body: `Muita gente tenta resolver ${data.pain} do jeito errado.\n\nA boa notícia é que existe um método para ${data.offer} que resolve isso.`,
    cta: "Clique no link da bio e saiba mais."
  }),
  aida: (data: any) => ({
    hook: `Pare de sofrer com ${data.pain} hoje mesmo.`,
    body: `Você já percebeu como isso afeta seu dia a dia?\n\nCom ${data.offer}, você retoma o controle.`,
    cta: "Chame no Direct agora."
  })
};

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

    const body = await req.json();
    const { setup, useAI = false, idempotency_key, draft_id, render_config, template_id } = body;
    
    // 1. Verificação de Idempotência
    if (idempotency_key) {
      const { data: existingBatch } = await supabase
        .from("creative_batches")
        .select("id, status")
        .eq("idempotency_key", idempotency_key)
        .maybeSingle();
      
      if (existingBatch) {
        return new Response(JSON.stringify({ 
          success: true, 
          batchId: existingBatch.id, 
          status: existingBatch.status,
          reused: true 
        }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    let prompt = body.prompt || body.finalPrompt || setup?.prompt || "Geração de criativo";
    
    // SANITIZAÇÃO: Limitar tamanho (4000 para prompt rico)
    // Removendo substituição de caracteres [<>] para manter integridade do hash SHA-256 entre front/back
    prompt = prompt.substring(0, 4000).trim();
    
    // 🔒 MODO SIMPLES: Quando o usuário está em modo Founder Native/Tweet (post nativo único),
    // forçamos APENAS 1 imagem por ação. Variações adicionais devem ser solicitadas
    // explicitamente pelo botão "Gerar nova versão".
    const visualMode = setup?.visualMode || body.visualMode || "default";
    const tplId = template_id || setup?.template_id || "";
    const isSimpleMode =
      body.simple_mode === true ||
      visualMode === "founder_native" ||
      visualMode === "tweet_style" ||
      (typeof tplId === "string" && tplId.startsWith("tpl-"));

    const requestedCount = Number(body.count || setup?.count || 1);
    const count = isSimpleMode ? 1 : Math.min(requestedCount, 48); // Hard cap de 48 slots

    if (isSimpleMode && requestedCount > 1) {
      console.log(`[simple-mode] count forced to 1 (received ${requestedCount}) — visualMode=${visualMode}`);
    } else if (isSimpleMode) {
      console.log(`[simple-mode] count forced to 1 — visualMode=${visualMode}`);
    }
    
    // 2. Criar Batch
    const { data: batch, error: batchError } = await supabase
      .from("creative_batches")
      .insert({
        prompt,
        count,
        total_jobs: count,
        status: "pending",
        idempotency_key,
        user_id: body.user_id,
        parent_batch_id: body.parent_batch_id // Suporte a replay
      })
      .select()
      .single();


    if (batchError) throw batchError;

    // 2.5 Criar Versão do Prompt
    try {
      const enc = new TextEncoder().encode(prompt);
      const hashBuffer = await crypto.subtle.digest("SHA-256", enc);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const prompt_hash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 12).toUpperCase();

      await supabase
        .from("creative_prompt_versions")
        .insert({
          batch_id: batch.id,
          user_id: body.user_id,
          prompt_text: prompt,
          prompt_hash,
          version_label: "Original (Geração)",
          metadata: { useAI, count }
        });
    } catch (verErr) {
      console.error("[versioning-error]", verErr);
      // Non-blocking
    }

    // 3. Vincular Draft se existir
    if (draft_id) {
      await supabase
        .from("creative_drafts")
        .update({ 
          batch_id: batch.id,
          pipeline_stage: 'generating',
          status: 'consumed' // Marcando como consumido pelo processo de geração
        })
        .eq("id", draft_id);
    }

    const jobs = [];
    for (let i = 0; i < count; i++) {
      let content = null;
      let status = "queued";  // Status inicial conforme constraint creative_jobs_status_check
      
      if (!useAI) {
        const formulaKey = i % 2 === 0 ? 'pas' : 'aida';
        const generated = FORMULAS[formulaKey as keyof typeof FORMULAS]({
          pain: setup?.pain || "este problema",
          offer: setup?.offer || "nossa solução"
        });
        content = {
          title: generated.hook,
          caption: `${generated.body}\n\n${generated.cta}`,
          type: "image",
          metadata: { engine: "deterministic", formula: formulaKey }
        };
        status = "completed";
      }

      // Consolidar layout_spec a partir do setup ou campos de topo
      const layout_spec = {
        template_id: template_id || setup?.template_id,
        render_config: render_config || setup?.render_config,
        is_assisted_mode: setup?.is_assisted_mode,
        pain: setup?.pain,
        offer: setup?.offer
      };

      jobs.push({
        batch_id: batch.id,
        slot_index: i,
        prompt,
        status,
        result_content: content,
        draft_id: draft_id,
        user_id: body.user_id,
        layout_spec,
        deadline_at: new Date(Date.now() + 300000).toISOString() // 5 minutos de deadline real
      });

    }

    const { error: jobsError } = await supabase
      .from("creative_jobs")
      .insert(jobs);

    if (jobsError) throw jobsError;

    if (!useAI) {
      await supabase
        .from("creative_batches")
        .update({ status: "completed" })
        .eq("id", batch.id);
    }

    const executionTime = Date.now() - startTime;
    await supabase.from("system_health_logs").insert({
      module: 'acelera-ia',
      check_type: 'create_batch',
      status: 'success',
      message: `Batch ${batch.id} criado com ${count} jobs${isSimpleMode ? " (modo simples)" : ""}.`,
      metadata: { draft_id, count, useAI, simple_mode: isSimpleMode, visual_mode: visualMode, execution_time_ms: executionTime }
    });

    return new Response(
      JSON.stringify({
        success: true,
        batchId: batch.id,
        useAI,
        completedImmediately: !useAI
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    console.error(`[batch-creation-error] ${error.message}`);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

