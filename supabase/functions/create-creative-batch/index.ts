import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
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

    const prompt = body.finalPrompt || body.prompt;
    const referenceImageUrl = body.referenceImageUrl || body.setup?.referenceImageUrl || null;
    const count = Number(body.count || body.setup?.count || 1);
    const variations = body.variations || body.setup?.variations || [];

    if (!prompt) {
      throw new Error("Prompt obrigatório.");
    }

    if (count < 1 || count > 20) {
      throw new Error("Count inválido. Use entre 1 e 20.");
    }

    const { data: batch, error: batchError } = await supabase
      .from("creative_batches")
      .insert({
        prompt,
        reference_image_url: referenceImageUrl,
        count,
        total_jobs: count,
        status: "pending",
      })
      .select()
      .single();

    if (batchError) throw batchError;

    const jobs = Array.from({ length: count }).map((_, index) => ({
      batch_id: batch.id,
      slot_index: index,
      prompt,
      reference_image_url: referenceImageUrl,
      variation: variations[index % variations.length] || null,
      status: "pending",
    }));

    const { error: jobsError } = await supabase
      .from("creative_jobs")
      .insert(jobs);

    if (jobsError) throw jobsError;

    return new Response(
      JSON.stringify({
        success: true,
        batchId: batch.id,
        totalJobs: count,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        error: String(error.message || error),
      }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
