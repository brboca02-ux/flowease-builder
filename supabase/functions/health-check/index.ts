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

    // Buscar métricas agregadas da view
    const { data: metrics, error } = await supabase
      .from("v_system_health_metrics")
      .select("*");

    if (error) throw error;

    // Calcular saúde geral baseada no worker de processamento
    const workerStats = metrics?.find(m => m.module === 'worker') || { health_score: 1.0 };
    const globalStatus = workerStats.health_score > 0.8 ? "HEALTHY" : (workerStats.health_score > 0.5 ? "DEGRADED" : "CRITICAL");

    const response = {
      status: globalStatus,
      timestamp: new Date().toISOString(),
      health_score: workerStats.health_score,
      metrics
    };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ status: "ERROR", message: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
