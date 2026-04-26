// Edge function: auto-pilot-generate
// Gera um lote semanal de posts usando a GEMINI_API_KEY se disponível.
// Foco em DSV Soluções.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

const FIXED_HASHTAGS: string[] = ["RecuperacaoDeCredito", "DSVSolucoes"];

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
  // (3:00 UTC ≈ 00:00 BRT America/Sao_Paulo)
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
  niche: string;
  audience: string;
  themeAnchor: string;
}): GeneratedPost[] {
  const theme = params.themeAnchor?.trim() || params.niche;
  const templates: Record<ContentCategory, (i: number) => Omit<GeneratedPost, "day_offset" | "time_slot" | "content_category">> = {
    educational: (i) => ({
      title: ["Como começar a limpar seu nome", "Organize sua recuperação de crédito", "O primeiro passo para negociar dívidas"][i % 3],
      caption: `Muita gente adia a recuperação de crédito porque acredita que precisa resolver tudo de uma vez. Na prática, o primeiro passo é entender quais dívidas estão ativas, separar prioridades e buscar uma negociação segura.\n\nPara ${params.audience}, isso significa sair do improviso e seguir um plano claro: confirmar valores, avaliar condições e evitar promessas sem registro.\n\nTema da semana: ${theme}.`,
      hashtags: ["EducacaoFinanceira", "NomeLimpo", "NegociacaoDeDividas"],
    }),
    engagement: (i) => ({
      title: ["Qual sua maior dúvida sobre nome limpo?", "Você sabe por onde começar?", "Mito ou verdade sobre dívidas"][i % 3],
      caption: `Quando o assunto é recuperação de crédito, a maior dificuldade costuma ser saber em quem confiar e qual passo tomar primeiro.\n\nConta aqui: hoje sua maior dúvida é entender a dívida, negociar com segurança ou voltar a ter crédito?\n\nA resposta ajuda a criar um caminho mais simples para quem quer reorganizar a vida financeira.`,
      hashtags: ["VidaFinanceira", "Credito", "Dividas"],
    }),
    inspirational: (i) => ({
      title: ["Recomeçar também é estratégia", "Nome limpo começa com decisão", "Um passo por vez"][i % 3],
      caption: `Ter restrição no nome não define a sua história. O que muda o cenário é transformar preocupação em ação: buscar informação, negociar com orientação e acompanhar cada etapa com atenção.\n\nO recomeço financeiro costuma acontecer aos poucos, mas cada passo certo reduz a ansiedade e aumenta o controle sobre o futuro.\n\nTema da semana: ${theme}.`,
      hashtags: ["Recomeco", "SaudeFinanceira", "Superacao"],
    }),
    sales: (i) => ({
      title: ["Quer ajuda para limpar seu nome?", "Negocie com mais segurança", "Recupere seu crédito com orientação"][i % 3],
      caption: `Se você quer entender suas opções para regularizar o nome, o caminho começa com uma análise cuidadosa do seu caso.\n\nA DSV Soluções orienta pessoas que buscam recuperação de crédito com clareza, segurança e acompanhamento. Chame no WhatsApp ou envie uma mensagem no Direct para saber o próximo passo.`,
      hashtags: ["Atendimento", "ConsultoriaFinanceira", "CreditoRecuperado"],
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

async function callBatchAI(prompt: { system: string; user: string }, useTools: boolean): Promise<GeneratedPost[]> {
  const body: Record<string, unknown> = {
    model: Deno.env.get("GEMINI_API_KEY") ? "gemini-2.0-flash" : "google/gemini-2.0-flash",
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
        "Content-Type": "application/json" 
      },
      body: JSON.stringify(body),
    }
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

    // 2. Load config + content profile + profile (timezone)
    const [cfgRes, { data: cp }, { data: prof }] = await Promise.all([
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
    }
    const tz = prof?.timezone ?? "America/Sao_Paulo";
    const config = cfg as unknown as AutoConfig;
    const contentProfile = (cp ?? {}) as ContentProfile;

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
    const niche = contentProfile.niche ?? "DSV Soluções — Recuperação de Crédito";
    const voice = contentProfile.voice_tone ?? "Autoridade empática";
    const audience = contentProfile.target_audience ?? "Pessoas com nome sujo querendo recuperar crédito";
    const forbidden = (contentProfile.forbidden_topics ?? []).join(", ");
    const signature = (contentProfile.signature_phrases ?? []).join(" | ");
    const themeAnchor = config.theme_anchor ?? "";

    const system = `Você é um Social Media Manager Sênior especialista em FINANÇAS e RECUPERAÇÃO DE CRÉDITO no mercado brasileiro, com foco em DSV Soluções.

VOZ: ${voice}.
NICHO: ${niche}.
AUDIÊNCIA: ${audience}.
${signature ? `FRASES-ASSINATURA: ${signature}.` : ""}
${forbidden ? `EVITE: ${forbidden}.` : ""}

REGRAS DE OURO INVIOLÁVEIS DSV:
1. O pagamento é SEMPRE antes do protocolo do nome.
2. O nome PODE ser limpo ANTES da quitação total da dívida.
3. NÃO mencione cidades, estados ou regiões específicas — a menos que apareçam explicitamente no NICHO ou AUDIÊNCIA acima.
4. Hashtags fixas (${FIXED_HASHTAGS.join(", ")}) serão adicionadas pelo sistema — você fornece +3 dinâmicas relevantes.

REGRAS DE GERAÇÃO:
- Use a function generate_weekly_batch.
- Cada post tem 80–2000 chars, captions ricas com quebras de linha.
- Para "sales" use CTA claro (WhatsApp/Direct).
- Para "engagement" use perguntas e enquetes.
- Para "educational" traga dicas práticas com números/dados.
- Para "inspirational" use storytelling de superação.
- NÃO repita títulos: ${recentTitles.join(" | ") || "(nenhum recente)"}.
${themeAnchor ? `- TEMA FIO CONDUTOR DA SEMANA: "${themeAnchor}"` : ""}`;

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
      generated = await callBatchAI({ system, user }, true);
    } catch (e) {
      const msg = (e as Error).message;
      generationMode = "local_fallback";
      generationWarning = msg === "RATE_LIMIT"
        ? "Limite temporário da IA atingido. Posts básicos foram criados sem IA."
        : msg === "CREDITS_EXHAUSTED"
          ? "Créditos da IA esgotados. Posts básicos foram criados sem IA."
          : "A IA avançada não respondeu. Posts básicos foram criados sem IA.";
      generated = buildLocalFallbackPosts({ slots, categories: cats, niche, audience, themeAnchor });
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

    if (rows.length > 0) {
      const { error: insErr } = await supabase.from("instagram_posts").insert(rows);
      if (insErr) throw insErr;
      const events = rows.map((r, i) => ({
        post_id: null as unknown as string, // we don't have ids here; use generic event by user
        user_id,
        event_type: "created" as const,
        payload: { source: "auto_pilot", batch_index: i, run_id: runId },
      }));
      // Skip events insert (no post_id); the run row is the event log
      void events;
    }

    // 10. Mark run success
    await supabase.from("autopilot_runs").update({
      status: rows.length > 0 ? "success" : "partial",
      posts_generated: rows.length,
      duration_ms: Date.now() - startedAt,
      completed_at: new Date().toISOString(),
      metadata: { skipped_due_to_conflict: generated.length - rows.length, generation_mode: generationMode, warning: generationWarning },
    }).eq("id", runId!);

    await supabase.from("auto_pilot_config").update({ last_generated_at: new Date().toISOString() }).eq("user_id", user_id);

    return new Response(JSON.stringify({ ok: true, posts_generated: rows.length, run_id: runId, generation_mode: generationMode, warning: generationWarning }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (e) {
    const errMsg = (e as Error).message;
    if (runId && userId) {
      try {
        await supabase.from("autopilot_runs").update({
          status: "failed",
          error_message: errMsg.slice(0, 500),
          duration_ms: Date.now() - startedAt,
          completed_at: new Date().toISOString(),
        }).eq("id", runId);
      } catch { /* ignore */ }
    }
    const status = errMsg === "CREDITS_EXHAUSTED" ? 402 : errMsg === "RATE_LIMIT" ? 429 : 500;
    return new Response(JSON.stringify({ error: errMsg }), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  }
});
