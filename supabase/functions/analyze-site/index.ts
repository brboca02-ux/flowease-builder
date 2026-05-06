import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const MAX_BYTES = 500_000;
const FETCH_TIMEOUT_MS = 9000;
const TEXT_LIMIT = 4000;

const FALLBACK_PATHS = ["/sobre", "/about", "/servicos", "/services", "/empresa", "/quem-somos"];

const TTL_BASE_MS = 24 * 60 * 60 * 1000; // 24h
const TTL_AI_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias

 interface AnalyzeResult {
   niche: string | null;
   communication_tone: string | null;
   target_audience: string | null;
   signature_phrases: string[];
   suggested_hashtags: string[];
   local_market: string | null;
   brand_palette: { primary: string; secondary: string; accent: string; bg: string; text: string } | null;
   instagram_safe_palette: { bg: string; text: string; cta: string } | null;
 }

interface PageContext {
  title: string;
  meta: string;
  ogTitle: string;
  ogDescription: string;
  ogSiteName: string;
  themeColor: string;
  styleColors: string[];
  visibleText: string;
  source: "home" | "fallback" | "og-only";
  fetchedUrl: string;
}

// Mapeamento local simples para classificação sem IA
const LOCAL_KEYWORDS: Record<string, { niche: string; audience: string }> = {
  "advogado": { niche: "Jurídico", audience: "Pessoas precisando de auxílio legal" },
  "direito": { niche: "Jurídico", audience: "Pessoas precisando de auxílio legal" },
  "dentista": { niche: "Saúde/Odontologia", audience: "Pessoas buscando tratamento dentário" },
  "clínica": { niche: "Saúde", audience: "Pacientes" },
  "marketing": { niche: "Marketing Digital", audience: "Empreendedores e empresas" },
  "agência": { niche: "Serviços B2B", audience: "Empresas" },
  "loja": { niche: "E-commerce/Varejo", audience: "Consumidores finais" },
  "imobiliária": { niche: "Imobiliário", audience: "Pessoas buscando comprar ou alugar imóveis" },
  "academia": { niche: "Fitness/Saúde", audience: "Pessoas buscando bem-estar" },
  "restaurante": { niche: "Gastronomia", audience: "Pessoas buscando alimentação fora de casa" },
  "crédito": { niche: "Financeiro", audience: "Pessoas com dívidas ou buscando empréstimos" },
};

function inferLocalClass(text: string) {
  const lowText = text.toLowerCase();
  for (const [key, val] of Object.entries(LOCAL_KEYWORDS)) {
    if (lowText.includes(key)) return val;
  }
  return { niche: "Geral/Serviços", audience: "Público geral" };
}

const TOOL = {
  type: "function",
  function: {
    name: "extract_brand_profile",
    description: "Extrai perfil de conteúdo e identidade visual de um site para uso em Instagram.",
    parameters: {
      type: "object",
      properties: {
        niche: { type: "string", description: "Nicho/segmento principal em 1 frase curta." },
         communication_tone: { type: "string", description: "Tom de voz (ex: educativo, descontraído, autoridade)." },
        target_audience: { type: "string", description: "Público-alvo em 1 frase." },
        signature_phrases: { type: "array", items: { type: "string" }, maxItems: 3 },
        suggested_hashtags: { type: "array", items: { type: "string" }, maxItems: 8 },
        local_market: { type: ["string", "null"] },
        brand_palette: {
          type: ["object", "null"],
          properties: {
            primary: { type: "string" },
            secondary: { type: "string" },
            accent: { type: "string" },
            bg: { type: "string" },
            text: { type: "string" },
          },
          required: ["primary", "secondary", "accent", "bg", "text"],
        },
        instagram_safe_palette: {
          type: ["object", "null"],
          properties: {
            bg: { type: "string" },
            text: { type: "string" },
            cta: { type: "string" },
          },
          required: ["bg", "text", "cta"],
        },
      },
       required: ["niche", "communication_tone", "target_audience", "signature_phrases", "suggested_hashtags", "local_market", "brand_palette", "instagram_safe_palette"],
    },
  },
} as const;

async function fetchHtml(url: string): Promise<string> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reader = res.body?.getReader();
    if (!reader) return await res.text();
    let received = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      chunks.push(value);
      if (received >= MAX_BYTES) {
        try { await reader.cancel(); } catch { /* ignore */ }
        break;
      }
    }
    const total = new Uint8Array(received);
    let pos = 0;
    for (const c of chunks) { total.set(c, pos); pos += c.byteLength; }
    return new TextDecoder().decode(total);
  } finally {
    clearTimeout(t);
  }
}

function pickMeta(html: string, key: string, attr: "name" | "property" = "name"): string {
  const re = new RegExp(`<meta\\s+${attr}=["']${key}["']\\s+content=["']([^"']+)["']`, "i");
  const reSwap = new RegExp(`<meta\\s+content=["']([^"']+)["']\\s+${attr}=["']${key}["']`, "i");
  return ((html.match(re)?.[1] ?? html.match(reSwap)?.[1] ?? "").trim()).slice(0, 400);
}

function extractContext(html: string, fetchedUrl: string, source: PageContext["source"]): PageContext {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim().slice(0, 200);
  const meta = pickMeta(html, "description");
  const ogTitle = pickMeta(html, "og:title", "property");
  const ogDescription = pickMeta(html, "og:description", "property");
  const ogSiteName = pickMeta(html, "og:site_name", "property");
  const themeColor = pickMeta(html, "theme-color");

  const styleBlocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const inlineStyles = [...html.matchAll(/style=["']([^"']+)["']/gi)].map((m) => m[1]).join(";");
  const colors = [...`${styleBlocks}\n${inlineStyles}`.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((m) => `#${m[1]}`);
  const styleColors = [...new Set(colors)].slice(0, 12);

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    title, meta, ogTitle, ogDescription, ogSiteName,
    themeColor, styleColors,
    visibleText: stripped.slice(0, TEXT_LIMIT),
    source, fetchedUrl,
  };
}

async function gatherContext(rawUrl: string): Promise<{ ctx: PageContext; warnings: string[] } | { error: string; firewall?: boolean }> {
  const warnings: string[] = [];
  let homeHtml: string;
  try {
    homeHtml = await fetchHtml(rawUrl);
  } catch (e) {
    const msg = (e as Error).message;
    const blocked = /HTTP (40[13]|429|503)/.test(msg) || msg.toLowerCase().includes("abort");
    return { error: blocked ? "O site bloqueou a leitura automática." : `Não consegui acessar o site (${msg}).`, firewall: blocked };
  }

  let ctx = extractContext(homeHtml, rawUrl, "home");

  if (!ctx.visibleText || ctx.visibleText.length < 120) {
    const base = new URL(rawUrl);
    for (const path of FALLBACK_PATHS) {
      try {
        const tryUrl = new URL(path, base).toString();
        const html = await fetchHtml(tryUrl);
        const c = extractContext(html, tryUrl, "fallback");
        if (c.visibleText.length >= 120) { ctx = c; break; }
      } catch { /* skip */ }
    }
  }

  if (!ctx.visibleText || ctx.visibleText.length < 120) {
    const ogText = [ctx.ogTitle, ctx.ogDescription, ctx.ogSiteName, ctx.title, ctx.meta].filter(Boolean).join(" — ");
    if (ogText.length >= 30) {
      ctx = { ...ctx, source: "og-only", visibleText: ogText };
    } else {
      return { error: "Conteúdo insuficiente para análise." };
    }
  }

  return { ctx, warnings };
}

async function callAI(systemPrompt: string, userPrompt: string, useTools: boolean): Promise<AnalyzeResult> {
  if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY ausente");
  const body: Record<string, unknown> = {
    model: "google/gemini-2.5-flash",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
  };
  if (useTools) {
    body.tools = [TOOL];
    body.tool_choice = { type: "function", function: { name: "extract_brand_profile" } };
  }
  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${LOVABLE_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) throw new Error("CREDITS_EXHAUSTED");
  if (!res.ok) throw new Error(`AI_HTTP_${res.status}`);
  const data = await res.json();
  const message = data.choices?.[0]?.message;
  const toolCall = message?.tool_calls?.[0];
  const argsStr = toolCall?.function?.arguments ?? message?.content ?? "{}";
  return JSON.parse(argsStr) as AnalyzeResult;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  
  try {
    const { url, force_refresh, skip_ai } = await req.json();
    const domain = new URL(url).hostname;
    const supabaseClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Check Cache
    if (!force_refresh) {
      const { data: cached } = await supabaseClient
        .from("scan_cache")
        .select("*")
        .eq("domain", domain)
        .maybeSingle();

      if (cached) {
        const now = Date.now();
        const lastScan = new Date(cached.last_scan_at).getTime();
        const isBaseValid = (now - lastScan) < TTL_BASE_MS;
        const isAiValid = (now - lastScan) < TTL_AI_MS;

        if (skip_ai && isBaseValid && cached.scan_base) {
          return new Response(JSON.stringify({ ok: true, result: cached.scan_base, cached: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
        }
        if (!skip_ai && isAiValid && cached.scan_ai) {
          return new Response(JSON.stringify({ ok: true, result: cached.scan_ai, cached: true }), { headers: { ...CORS, "Content-Type": "application/json" } });
        }
      }
    }

    // 2. Scan Base (Gratuito)
    const gathered = await gatherContext(url);
    if ("error" in gathered) {
      return new Response(JSON.stringify({ ok: false, error: gathered.error }), { headers: { ...CORS, "Content-Type": "application/json" } });
    }
    const { ctx } = gathered;
    const classification = inferLocalClass(ctx.visibleText + " " + ctx.title + " " + ctx.meta);

     const baseResult: AnalyzeResult = {
       niche: classification.niche,
       communication_tone: "Profissional",
       target_audience: classification.audience,
       signature_phrases: [],
       suggested_hashtags: [],
       local_market: null,
       brand_palette: ctx.themeColor ? { primary: ctx.themeColor, secondary: "#666666", accent: ctx.themeColor, bg: "#ffffff", text: "#333333" } : null,
       instagram_safe_palette: null,
     };

    // Save Base result immediately
    await supabaseClient.from("scan_cache").upsert({
      domain,
      scan_base: baseResult,
      last_scan_at: new Date().toISOString()
    }, { onConflict: "domain" });

    if (skip_ai) {
      return new Response(JSON.stringify({ ok: true, result: baseResult, mode: "base" }), { headers: { ...CORS, "Content-Type": "application/json" } });
    }

    // 3. Scan AI (Deep Scan)
    const system = `Analise o site e extraia perfil de marca.`;
    const user = `URL: ${ctx.fetchedUrl}\nTITLE: ${ctx.title}\nTEXTO: ${ctx.visibleText}`;
    
    let aiResult: AnalyzeResult;
    try {
      aiResult = await callAI(system, user, true);
      // Save AI result
      await supabaseClient.from("scan_cache").update({
        scan_ai: aiResult,
        last_scan_at: new Date().toISOString()
      }).eq("domain", domain);

      return new Response(JSON.stringify({ ok: true, result: aiResult, mode: "ai" }), { headers: { ...CORS, "Content-Type": "application/json" } });
    } catch (e) {
      const msg = (e as Error).message;
      return new Response(JSON.stringify({ 
        ok: true, 
        result: baseResult, 
        mode: "fallback", 
        warning: msg === "RATE_LIMIT" || msg === "CREDITS_EXHAUSTED" ? "Usando análise básica (IA indisponível)" : "Erro na análise profunda" 
      }), { headers: { ...CORS, "Content-Type": "application/json" } });
    }

  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: (e as Error).message }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
  }
});

