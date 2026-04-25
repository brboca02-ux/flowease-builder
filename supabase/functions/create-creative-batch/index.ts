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

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const body = await req.json();
    const { setup, useAI = false } = body;
    
    const prompt = body.finalPrompt || body.prompt || setup?.prompt || "Geração de criativo";
    const count = Number(body.count || setup?.count || 1);
    
    // Create batch
    const { data: batch, error: batchError } = await supabase
      .from("creative_batches")
      .insert({
        prompt,
        count,
        total_jobs: count,
        status: "pending",
      })
      .select()
      .single();

    if (batchError) throw batchError;

    const jobs = [];
    for (let i = 0; i < count; i++) {
      let content = null;
      let status = "pending";
      
      // Se não for usar IA, gera determinístico agora mesmo
      if (!useAI) {
        const formulaKey = i % 2 === 0 ? 'pas' : 'aida';
        const generated = FORMULAS[formulaKey]({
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

      jobs.push({
        batch_id: batch.id,
        slot_index: i,
        prompt,
        status,
        result_content: content,
      });
    }

    const { error: jobsError } = await supabase
      .from("creative_jobs")
      .insert(jobs);

    if (jobsError) throw jobsError;

    // Se todos os jobs foram resolvidos sem IA, marca o batch como concluído
    if (!useAI) {
      await supabase
        .from("creative_batches")
        .update({ status: "completed" })
        .eq("id", batch.id);
    }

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
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
