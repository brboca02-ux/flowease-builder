 // Edge function: auto-pilot-generate
 // Gera um lote semanal de posts usando a GEMINI_API_KEY se disponível.
 // Gera posts contextualizados via GenerationContext.
 //
 // Hardening P0.4: catches silenciosos substituídos por logAutopilotRun,
 // que grava em public.autopilot_run_logs via RPC log_autopilot_run.
 // P1.10: timeout + AbortController (20s) na chamada à IA.

 import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.47.1";
 import { buildGenerationContext } from "../_shared/generation-context.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Hard cap para evitar que a edge exceda o timeout do worker.
const AI_CALL_TIMEOUT_MS = 20_000;

interface AutoConfig {
  user_id: string;
  posts_per_day: number;
  active_days: number[];
  posting_times: string[];
  mix_educational: number;
  mix_engagement: number;
  mix_inspirational: number;
  mix_sales: number;
  theme_anchor: string | null;
  require_approval: boolean;
}

interface ContentProfile {
  niche: string | null;
  voice_tone: string | null;
  target_audience: string | null;
  signature_phrases: string[] | null;
  forbidden_topics: string[] | null;
}

interface GeneratedPost {
  day_offset: number;
  time_slot: string;
  content_category: "educational" | "engagement" | "inspirational" | "sales";
  title: string;
  caption: string;
  hashtags: string[];
}

type ContentCategory = GeneratedPost["content_category"];

 const FIXED_HASHTAGS: string[] = [];

const BATCH_TOOL = {
  type: "function",
  function: {
    name: "generate_weekly_batch",
    description: "Gera um lote de posts para a semana seguindo o mix de categorias.",
    parameters: {
      type: "object",
      properties: {
        posts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              day_offset: { type: "integer", minimum: 0, maximum: 6, description: "Dias a partir de segunda da semana alvo" },
              time_slot: { type: "string", description: "HH:MM:SS" },
              content_category: { type: "string", enum: ["educational", "engagement", "inspirational", "sales"] },
              title: { type: "string", maxLength: 100 },
              caption: { type: "string", minLength: 80, maxLength: 2000 },
              hashtags: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 5, description: "3 hashtags dinâmicas SEM o # (as fixas serão adicionadas depois)" },
            },
            required: ["day_offset", "time_slot", "content_category", "title", "caption", "hashtags"],
            additionalProperties: false,
          },
        },
      },
      required: ["posts"],
      additionalProperties: false,
    },
  },
} as const;

function startOfNextWeek(tz: string): Date {
  // Monday 00:00 in user's tz, returned as UTC Date
  const now = new Date();
  const utcMs = now.getTime();
  const tzNow = new Date(utcMs);
  // simplified: compute days until next monday in UTC then adjust
  const day = tzNow.getUTCDay(); // 0=Sun..6=Sat
  const daysUntilMon = (8 - day) % 7 || 7;
  const monday = new Date(Date.UTC(tzNow.getUTCFullYear(), tzNow.getUTCMonth(), tzNow.getUTCDate() + daysUntilMon, 3, 0, 0));
  // (3:00 UTC ≈ 00:00 BRT America/Sao_Paulo) — aproximação; DST não se aplica a America/Sao_Paulo hoje.
  return monday;
}

function distributeCategories(cfg: AutoConfig, totalPosts: number): ("educational" | "engagement" | "inspirational" | "sales")[] {
  const counts = {
    educational: Math.round((cfg.mix_educational / 100) * totalPosts),
    engagement: Math.round((cfg.mix_engagement / 100) * totalPosts),
    inspirational: Math.round((cfg.mix_inspirational / 100) * totalPosts),
    sales: Math.round((cfg.mix_sales / 100) * totalPosts),
  };
  const result: ("educational" | "engagement" | "inspirational" | "sales")[] = [];
  for (const [k, n] of Object.entries(counts)) {
    for (let i = 0; i < n; i++) result.push(k as "educational" | "engagement" | "inspirational" | "sales");
  }
  while (result.length < totalPosts) result.push("educational");
  while (result.length > totalPosts) result.pop();
  return result;
}

 function buildLocalFallbackPosts(params: {
   slots: { day_offset: number; time_slot: string }[];
   categories: ContentCategory[];
   ctx: any;
   themeAnchor: string;
 }): GeneratedPost[] {
   const { ctx, themeAnchor } = params;
   const theme = themeAnchor?.trim() || ctx.niche;
   const templates: Record<ContentCategory, (i: number) => Omit<GeneratedPost, "day_offset" | "time_slot" | "content_category">> = {
     educational: (i) => ({
       title: [`Dica ${i + 1} sobre ${ctx.niche}`, `Como melhorar em ${ctx.niche}`, `O que você precisa saber sobre ${ctx.niche}`][i % 3],
       caption: `Muitas pessoas buscam evoluir em ${ctx.niche} mas não sabem por onde começar. O segredo está em focar em ${ctx.core_offer} e entender as necessidades de ${ctx.target_audience}.\n\nPara ter resultados reais, é preciso consistência e a estratégia certa.\n\nTema da semana: ${theme}.`,
       hashtags: ["DicaDoDia", "Estrategia", "Sucesso"],
     }),
     engagement: (i) => ({
       title: [`Qual sua dúvida sobre ${ctx.niche}?`, `Você já pensou nisso?`, `Pergunta do dia`][i % 3],
       caption: `No mundo de ${ctx.niche}, qual é o seu maior desafio hoje? Queremos saber como ${ctx.core_offer} pode te ajudar a chegar mais longe.\n\nDeixe seu comentário abaixo!`,
       hashtags: ["Interacao", "Duvidas", "Comunidade"],
     }),
     inspirational: (i) => ({
       title: ["A jornada importa", "Decisão é o primeiro passo", "Evolução constante"][i % 3],
       caption: `O sucesso em ${ctx.niche} não acontece da noite para o dia. É uma construção baseada em ${ctx.communication_tone}. Cada pequeno passo conta na sua trajetória rumo ao que você deseja conquistar.\n\nTema da semana: ${theme}.`,
       hashtags: ["Inspiracao", "Foco", "Resultados"],
     }),
     sales: (i) => ({
       title: [`Conheça ${ctx.core_offer}`, `Sua chance de mudar`, `A solução para ${ctx.target_audience}`][i % 3],
       caption: `Se você busca ${ctx.core_offer}, temos a solução ideal para você. Nossa equipe está pronta para te atender com foco total em ${ctx.niche}.\n\n${ctx.primary_cta}`,
       hashtags: ["Oferta", "Solucao", "Oportunidade"],
     }),
   };

   return params.slots.map((slot, index) => {
     const content_category = params.categories[index] ?? "educational";
     return {
       ...slot,
       content_category,
       ...templates[content_category](index),
     };
   });
 }

/**
 * Grava um log estruturado da run. Nunca lança — se o log falhar,
 * escreve no stderr do worker para não derrubar o fluxo principal.
 */
async function logAutopilotRun(
  supabase: SupabaseClient,
  runId: string | null,
  userId: string | null,
  level: "debug" | "info" | "warn" | "error",
  scope: string,
  message: string,
  payload: Record<string, unknown> = {},
): Promise<void> {
  try {
    const { error } = await supabase.rpc("log_autopilot_run", {
      p_run_id: runId,
      p_user_id: userId,
      p_level: level,
      p_scope: scope,
      p_message: message.slice(0, 2000),
      p_payload: payload,
    });
    if (error) {
      console.error(`[autopilot-log-fail] scope=${scope} msg=${message} err=${error.message}`);
    }
  } catch (e) {
    console.error(`[autopilot-log-throw] scope=${scope} msg=${message}`, e);
  }
}

async function callBatchAI(
  prompt: { system: string; user: string },
  useTools: boolean,
  signal?: AbortSignal,
): Promise<GeneratedPost[]> {
  const body: Record<string, unknown> = {
    model: Deno.env.get("GEMINI_API_KEY") ? "google/gemini-2.5-flash" : "google/gemini-2.5-flash",
    messages: [
      { role: "system", content: prompt.system },
      { role: "user", content: prompt.user },
    ],
  };
  if (useTools) {
    body.tools = [BATCH_TOOL];
    body.tool_choice = { type: "function", function: { name: "generate_weekly_batch" } };
  }
  const res = await fetch(
    Deno.env.get("GEMINI_API_KEY")
      ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
      : "https://ai.gateway.lovable.dev/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${Deno.env.get("GEMINI_API_KEY") || LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    },
  );
  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) throw new Error("CREDITS_EXHAUSTED");
  if (!res.ok) throw new Error(`AI_HTTP_${res.status}`);
  const data = await res.json();
  const tc = data.choices?.[0]?.message?.tool_calls?.[0];
  const raw = tc?.function?.arguments ?? data.choices?.[0]?.message?.content ?? "{}";
  const parsed = JSON.parse(raw);
  return (parsed.posts ?? parsed) as GeneratedPost[];
}

async function callBatchAIWithTimeout(
  prompt: { system: string; user: string },
  useTools: boolean,
  timeoutMs: number,
): Promise<GeneratedPost[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await callBatchAI(prompt, useTools, controller.signal);
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      throw new Error("AI_TIMEOUT");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  const supabase = createClient(SUPABASE_URL, SERVICE_KEY);
  let userId: string | null = null;
  let runId: string | null = null;
  const startedAt = Date.now();

  try {
    const { user_id, triggered_by = "manual" } = await req.json();
    if (!user_id || typeof user_id !== "string") {
      return new Response(JSON.stringify({ error: "user_id obrigatório" }), { status: 400, headers: { ...CORS, "Content-Type": "application/json" } });
    }
    userId = user_id;

    // 1. Insert running row
    const { data: runRow, error: runErr } = await supabase.from("autopilot_runs").insert({
      user_id, triggered_by, status: "running",
    }).select("id").single();
    if (runErr) throw runErr;
    runId = runRow.id;

    await logAutopilotRun(supabase, runId, userId, "info", "run_start", "AutoPilot run iniciada", {
      triggered_by,
    });

    // 2. Load config + content profile + profile (timezone)
     const [cfgRes, { data: profile }, { data: prof }] = await Promise.all([
       supabase.from("auto_pilot_config").select("*").eq("user_id", user_id).maybeSingle(),
       supabase.from("user_content_profile").select("*").eq("user_id", user_id).maybeSingle(),
       supabase.from("profiles").select("timezone").eq("user_id", user_id).maybeSingle(),
     ]);
    let cfg = cfgRes.data;
    // Auto-cria config padrão se não existir (primeiro disparo manual / teste)
    if (!cfg) {
      const { data: newCfg, error: insErr } = await supabase
        .from("auto_pilot_config")
        .insert({ user_id, enabled: false })
        .select("*")
        .single();
      if (insErr) throw new Error(`Falha ao criar config padrão: ${insErr.message}`);
      cfg = newCfg;
      await logAutopilotRun(supabase, runId, userId, "info", "config_bootstrap", "Config padrão criada");
    }
     const tz = prof?.timezone ?? "America/Sao_Paulo";
     const config = cfg as unknown as AutoConfig;
      const ctx = buildGenerationContext(profile);

    // 3. Compute next week date range
    const monday = startOfNextWeek(tz);
    const endWeek = new Date(monday.getTime() + 7 * 86400000);

    // 4. Read recent posts to avoid theme repetition
    const { data: recent } = await supabase
      .from("instagram_posts").select("title, content_category")
      .eq("user_id", user_id).order("created_at", { ascending: false }).limit(10);
    const recentTitles = (recent ?? []).map((r) => r.title).filter(Boolean).slice(0, 10);

    // 5. Read manual posts already in target week to avoid overwriting slots
    const { data: existing } = await supabase
      .from("instagram_posts").select("scheduled_at")
      .eq("user_id", user_id)
      .gte("scheduled_at", monday.toISOString())
      .lt("scheduled_at", endWeek.toISOString());
    const occupied = new Set((existing ?? []).map((e) => new Date(e.scheduled_at!).toISOString()));

    // 6. Build target slots
    const slots: { day_offset: number; time_slot: string }[] = [];
    for (const d of config.active_days) {
      const offset = d === 0 ? 6 : d - 1; // 0=Sun -> day_offset 6, 1=Mon -> 0
      for (const t of config.posting_times) {
        slots.push({ day_offset: offset, time_slot: t });
      }
    }
    const totalSlots = slots.length;
    const cats = distributeCategories(config, totalSlots);

    // 7. Build prompt
    const themeAnchor = config.theme_anchor ?? "";

     const system = `Você é um Social Media Manager Senior e estrategista de conteúdo.
 Marca: ${ctx.company_name}
 Nicho: ${ctx.niche}
  Público-alvo: ${ctx.target_audience}
  Tom de voz: ${ctx.communication_tone}
  
  DNA EDITORIAL:
  Objetivo Dominante: ${ctx.editorial_dna?.dominant_objective || "Autoridade"}
  Palavras-chave de Estilo: ${ctx.editorial_dna?.style_keywords?.join(", ") || "editorial, premium"}
  Padrões de Gancho: ${ctx.editorial_dna?.top_hooks_patterns?.join(" | ") || ""}
  Vocabulário: ${ctx.editorial_dna?.vocabulary_expansion?.join(", ") || ""}
 Oferta principal: ${ctx.core_offer}
 CTA Sugerido: ${ctx.primary_cta}
 ${ctx.signature_phrases.length > 0 ? "Frases de assinatura: " + ctx.signature_phrases.join(" | ") : ""}
 ${ctx.forbidden_topics.length > 0 ? "TÓPICOS PROIBIDOS: " + ctx.forbidden_topics.join(", ") : ""}
 ${ctx.keywords.length > 0 ? "Palavras-chave: " + ctx.keywords.join(", ") : ""}
 
 NÃO mencione localizações específicas (cidades, estados) a menos que constem no nicho/marca.
 
 REGRAS DE GERAÇÃO:
 - Use a function generate_weekly_batch.
 - Cada post tem 80–2000 chars, captions ricas com quebras de linha.
 - Para "sales" use CTA claro (${ctx.primary_cta}).
 - Para "engagement" use perguntas e enquetes.
 - Para "educational" traga dicas práticas com números/dados.
 - Para "inspirational" traga storytelling.
 - NÃO repita títulos: ${recentTitles.join(" | ") || "(nenhum recente)"}.
 ${themeAnchor ? "- TEMA FIO CONDUTOR DA SEMANA: " + themeAnchor : ""}`;

    const user = `Gere ${totalSlots} posts seguindo a distribuição:
${cats.map((c, i) => `${i + 1}. ${c} — slot day_offset=${slots[i].day_offset} time=${slots[i].time_slot}`).join("\n")}

Cada post deve ter:
- day_offset/time_slot conforme acima (use exatamente esses valores)
- content_category conforme acima
- title curto (até 100 chars)
- caption rica
- 3 hashtags dinâmicas SEM o # (apenas a palavra)`;

    // 8. Call AI (with local fallback when AI credits/rate limit are unavailable)
    let generated: GeneratedPost[];
    let generationMode: "ai" | "local_fallback" = "ai";
    let generationWarning: string | null = null;
    try {
      generated = await callBatchAIWithTimeout({ system, user }, true, AI_CALL_TIMEOUT_MS);
      await logAutopilotRun(supabase, runId, userId, "info", "ai_call", "IA respondeu com sucesso", {
        model: "google/gemini-2.5-flash",
        posts_count: generated?.length ?? 0,
      });
    } catch (e) {
      const msg = (e as Error).message;
      generationMode = "local_fallback";
      generationWarning = msg === "RATE_LIMIT"
        ? "Limite temporário da IA atingido. Posts básicos foram criados sem IA."
        : msg === "CREDITS_EXHAUSTED"
          ? "Créditos da IA esgotados. Posts básicos foram criados sem IA."
          : msg === "AI_TIMEOUT"
            ? "A IA demorou mais de 20s. Posts básicos foram criados sem IA."
            : "A IA avançada não respondeu. Posts básicos foram criados sem IA.";
      generated = buildLocalFallbackPosts({ slots, categories: cats, ctx, themeAnchor });
      await logAutopilotRun(supabase, runId, userId, "warn", "ai_fallback", generationWarning, {
        error_code: msg,
      });
    }

    // 9. Insert posts
    const rows = generated
      .filter((g) => g && typeof g.day_offset === "number" && g.time_slot && g.caption)
      .map((g) => {
        const [hh, mm, ss] = g.time_slot.split(":").map((n) => parseInt(n, 10));
        const scheduled = new Date(monday);
        scheduled.setUTCDate(scheduled.getUTCDate() + g.day_offset);
        scheduled.setUTCHours(scheduled.getUTCHours() + (hh ?? 0));
        scheduled.setUTCMinutes(mm ?? 0);
        scheduled.setUTCSeconds(ss ?? 0);
        if (occupied.has(scheduled.toISOString())) return null;
        const allHashtags = [...new Set([...(g.hashtags ?? []).map((h) => h.replace(/^#/, "")), ...FIXED_HASHTAGS])].map((h) => `#${h}`);
        return {
          user_id,
          title: g.title,
          caption: g.caption,
          hashtags: allHashtags,
          post_type: "feed" as const,
          status: config.require_approval ? ("draft" as const) : ("scheduled" as const),
          pending_approval: config.require_approval,
          source: "auto_pilot",
          content_category: g.content_category,
          scheduled_at: scheduled.toISOString(),
          timezone: tz,
          generation_metadata: { run_id: runId, theme: themeAnchor || null, model: generationMode === "ai" ? "google/gemini-2.5-flash" : "local_fallback", warning: generationWarning },
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    const conflictCount = generated.length - rows.length;
    if (conflictCount > 0) {
      await logAutopilotRun(supabase, runId, userId, "info", "slot_conflict", `${conflictCount} slots já ocupados por posts manuais, pulados`, {
        skipped_due_to_conflict: conflictCount,
      });
    }

    if (rows.length > 0) {
      // Insere e captura IDs para gerar post_events (antes não havia rastreio
      // por post nos criados pelo piloto).
      const { data: inserted, error: insErr } = await supabase
        .from("instagram_posts")
        .insert(rows)
        .select("id");
      if (insErr) throw insErr;

      const eventRows = (inserted ?? []).map((row, i) => ({
        post_id: row.id,
        user_id,
        event_type: "created" as const,
        payload: { source: "auto_pilot", batch_index: i, run_id: runId, generation_mode: generationMode },
      }));
      if (eventRows.length > 0) {
        const { error: evErr } = await supabase.from("post_events").insert(eventRows);
        if (evErr) {
          await logAutopilotRun(supabase, runId, userId, "warn", "post_events_insert", `Falha ao gravar post_events: ${evErr.message}`);
        }
      }
    }

    // 10. Mark run success / partial
    const finalStatus: "success" | "partial" = rows.length > 0 ? "success" : "partial";
    const { error: updErr } = await supabase.from("autopilot_runs").update({
      status: finalStatus,
      posts_generated: rows.length,
      duration_ms: Date.now() - startedAt,
      completed_at: new Date().toISOString(),
      warning: generationWarning,
      metadata: { skipped_due_to_conflict: conflictCount, generation_mode: generationMode, warning: generationWarning },
    }).eq("id", runId!);
    if (updErr) {
      await logAutopilotRun(supabase, runId, userId, "error", "run_update", `Falha ao atualizar run final: ${updErr.message}`);
    }

    await supabase.from("auto_pilot_config").update({ last_generated_at: new Date().toISOString() }).eq("user_id", user_id);

    return new Response(JSON.stringify({ ok: true, posts_generated: rows.length, run_id: runId, generation_mode: generationMode, warning: generationWarning, status: finalStatus }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (e) {
    const errMsg = (e as Error).message;
    if (runId && userId) {
      const { error: updErr } = await supabase.from("autopilot_runs").update({
        status: "failed",
        error_message: errMsg.slice(0, 500),
        duration_ms: Date.now() - startedAt,
        completed_at: new Date().toISOString(),
      }).eq("id", runId);
      if (updErr) {
        // Segundo nível de defesa: log via RPC (SECURITY DEFINER) não depende
        // da policy de UPDATE da tabela.
        await logAutopilotRun(supabase, runId, userId, "error", "run_update_fail", `Falha ao marcar run como failed: ${updErr.message}`, {
          original_error: errMsg,
        });
      }
      await logAutopilotRun(supabase, runId, userId, "error", "run_fatal", errMsg, {
        stack: (e as Error).stack,
      });
    }
    const status = errMsg === "CREDITS_EXHAUSTED" ? 402 : errMsg === "RATE_LIMIT" ? 429 : 500;
    return new Response(JSON.stringify({ error: errMsg }), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  }
});
