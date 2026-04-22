// Edge function: analyze a website URL and extract content profile + brand palette
// Native scraping with OG-tags fallback and multi-page retry. No Make dependency.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const MAX_BYTES = 500_000;
const FETCH_TIMEOUT_MS = 9000;
const TEXT_LIMIT = 4000;

// Páginas internas que tentamos quando a home está vazia (SPA sem SSR)
const FALLBACK_PATHS = ["/sobre", "/about", "/servicos", "/services", "/empresa", "/quem-somos"];

interface AnalyzeResult {
  niche: string | null;
  voice_tone: string | null;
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

const TOOL = {
  type: "function",
  function: {
    name: "extract_brand_profile",
    description: "Extrai perfil de conteúdo e identidade visual de um site para uso em Instagram.",
    parameters: {
      type: "object",
      properties: {
        niche: { type: "string", description: "Nicho/segmento principal em 1 frase curta." },
        voice_tone: { type: "string", description: "Tom de voz (ex: educativo, descontraído, autoridade)." },
        target_audience: { type: "string", description: "Público-alvo em 1 frase." },
        signature_phrases: { type: "array", items: { type: "string" }, maxItems: 3 },
        suggested_hashtags: { type: "array", items: { type: "string" }, maxItems: 8, description: "Sem #, ex: marketing" },
        local_market: { type: ["string", "null"], description: "Cidade/região se detectada (ex: São Paulo/SP)" },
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
          additionalProperties: false,
        },
        instagram_safe_palette: {
          type: ["object", "null"],
          properties: {
            bg: { type: "string" },
            text: { type: "string" },
            cta: { type: "string" },
          },
          required: ["bg", "text", "cta"],
          additionalProperties: false,
        },
      },
      required: [
        "niche",
        "voice_tone",
        "target_audience",
        "signature_phrases",
        "suggested_hashtags",
        "local_market",
        "brand_palette",
        "instagram_safe_palette",
      ],
      additionalProperties: false,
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
        // User-Agent realista para reduzir bloqueio por firewall/CDN
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 13_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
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
    // Firewall / bloqueio de bot
    const blocked = /HTTP (40[13]|429|503)/.test(msg) || msg.toLowerCase().includes("abort");
    return { error: blocked
      ? "O site bloqueou a leitura automática (firewall ou anti-bot)."
      : `Não consegui acessar o site (${msg}).`, firewall: blocked };
  }

  let ctx = extractContext(homeHtml, rawUrl, "home");

  // SPA sem SSR? Tenta páginas internas
  if (!ctx.visibleText || ctx.visibleText.length < 120) {
    warnings.push("Home parece SPA sem SSR — tentando páginas internas.");
    const base = new URL(rawUrl);
    for (const path of FALLBACK_PATHS) {
      try {
        const tryUrl = new URL(path, base).toString();
        const html = await fetchHtml(tryUrl);
        const c = extractContext(html, tryUrl, "fallback");
        if (c.visibleText.length >= 120) { ctx = c; break; }
      } catch { /* tenta próxima */ }
    }
  }

  // Ainda vazio: se temos OG tags, segue só com metadados
  if (!ctx.visibleText || ctx.visibleText.length < 120) {
    const ogText = [ctx.ogTitle, ctx.ogDescription, ctx.ogSiteName, ctx.title, ctx.meta].filter(Boolean).join(" — ");
    if (ogText.length >= 30) {
      warnings.push("Conteúdo visível vazio — usando apenas metadados públicos (OG tags).");
      ctx = { ...ctx, source: "og-only", visibleText: ogText };
    } else {
      return { error: "O site não retornou conteúdo legível e não tem metadados públicos suficientes. Tente colar a URL de uma página interna específica (ex.: /sobre, /servicos)." };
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
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (res.status === 429) throw new Error("RATE_LIMIT");
  if (res.status === 402) throw new Error("CREDITS_EXHAUSTED");
  if (!res.ok) throw new Error(`AI_HTTP_${res.status}`);
  const data = await res.json();
  const message = data.choices?.[0]?.message;
  const toolCall = message?.tool_calls?.[0];
  const argsStr = toolCall?.function?.arguments ?? message?.content ?? "{}";
  try {
    return JSON.parse(argsStr) as AnalyzeResult;
  } catch {
    throw new Error("PARSE_ERROR");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const { url } = await req.json();
    if (typeof url !== "string" || !/^https?:\/\//i.test(url) || url.length > 500) {
      return new Response(JSON.stringify({ ok: false, error: "URL inválida" }), {
        status: 200, headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const gathered = await gatherContext(url);
    if ("error" in gathered) {
      return new Response(JSON.stringify({
        ok: false,
        error: gathered.error,
        firewall: gathered.firewall ?? false,
      }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
    }
    const { ctx, warnings } = gathered;

    const system = `Você é um especialista em branding e marketing de conteúdo. Analise as informações abaixo e extraia o perfil de marca com precisão. Use a função fornecida.
REGRAS:
- Hexes em formato #RRGGBB.
- brand_palette = cores reais detectadas no site (theme-color/CSS).
- instagram_safe_palette = cores OTIMIZADAS para legibilidade em feed Instagram (contraste WCAG AA ≥ 4.5:1 entre bg e text).
- Se não houver cores detectáveis, retorne null nas paletas (não invente).
- Se identificar palavras-chave como "recuperação de crédito", "reestruturação bancária", "negociação de dívidas", classifique o nicho com precisão.
- Voice tone deve refletir o que o texto demonstra (ex.: "Autoridade técnica e empática" para sites jurídicos/financeiros).
- NÃO mencione cidade específica salvo se aparecer explicitamente no texto.`;

    const user = `URL ANALISADA: ${ctx.fetchedUrl}
FONTE: ${ctx.source === "og-only" ? "Apenas metadados públicos (OG tags)" : ctx.source === "fallback" ? "Página interna (home era SPA)" : "Home"}

OG TITLE: ${ctx.ogTitle || "(none)"}
OG DESCRIPTION: ${ctx.ogDescription || "(none)"}
OG SITE NAME: ${ctx.ogSiteName || "(none)"}
TITLE: ${ctx.title}
META DESCRIPTION: ${ctx.meta}
THEME COLOR: ${ctx.themeColor || "(none)"}
CORES DETECTADAS NO CSS: ${ctx.styleColors.join(", ") || "(none)"}

TEXTO VISÍVEL (até ${TEXT_LIMIT} chars):
${ctx.visibleText}`;

    let result: AnalyzeResult;
    try {
      result = await callAI(system, user, true);
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === "RATE_LIMIT") return new Response(JSON.stringify({ ok: false, error: "Muitas tentativas. Aguarde alguns minutos." }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
      if (msg === "CREDITS_EXHAUSTED") return new Response(JSON.stringify({ ok: false, error: "Créditos da IA esgotados. Adicione créditos em Settings > Workspace > Usage." }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
      try {
        const fallbackUser = `Em JSON puro (sem markdown), extraia: niche, voice_tone, target_audience (strings curtas) com base em:\n${user.slice(0, 1800)}`;
        const fallbackSystem = `Responda APENAS com JSON válido com chaves: niche, voice_tone, target_audience, signature_phrases ([]), suggested_hashtags ([]), local_market (null), brand_palette (null), instagram_safe_palette (null).`;
        result = await callAI(fallbackSystem, fallbackUser, false);
      } catch (e2) {
        return new Response(JSON.stringify({
          ok: false,
          error: "Não foi possível ler todos os detalhes automaticamente. Por favor, ajuste os campos manualmente.",
          detail: (e2 as Error).message,
        }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
      }
    }

    return new Response(JSON.stringify({
      ok: true,
      result,
      meta: {
        source: ctx.source,
        fetched_url: ctx.fetchedUrl,
        warnings,
      },
    }), { headers: { ...CORS, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: (e as Error).message }), {
      status: 200,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
