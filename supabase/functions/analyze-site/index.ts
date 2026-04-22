// Edge function: analyze a website URL and extract content profile + brand palette
// Uses Lovable AI Gateway with tool calling for structured output. Failover with safe prompt.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const MAX_BYTES = 500_000;
const FETCH_TIMEOUT_MS = 8000;
const TEXT_LIMIT = 3000;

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
            primary: { type: "string", description: "Hex da cor primária ex #1a2b3c" },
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
          description: "Paleta otimizada para legibilidade no Instagram (contraste WCAG AA ≥ 4.5:1)",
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
      headers: { "User-Agent": "Mozilla/5.0 (compatible; AutoFlowBot/1.0)" },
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

function extractContext(html: string): { title: string; meta: string; themeColor: string; styleColors: string[]; visibleText: string } {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "").trim().slice(0, 200);
  const meta = (html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i)?.[1] ?? "").trim().slice(0, 300);
  const themeColor = (html.match(/<meta\s+name=["']theme-color["']\s+content=["']([^"']+)["']/i)?.[1] ?? "").trim();
  const styleBlocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const inlineStyles = [...html.matchAll(/style=["']([^"']+)["']/gi)].map((m) => m[1]).join(";");
  const colorPool = `${styleBlocks}\n${inlineStyles}`;
  const colors = [...colorPool.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((m) => `#${m[1]}`);
  const styleColors = [...new Set(colors)].slice(0, 12);

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { title, meta, themeColor, styleColors, visibleText: stripped.slice(0, TEXT_LIMIT) };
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
      return new Response(JSON.stringify({ ok: false, error: "URL inválida" }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
    }

    let html: string;
    try {
      html = await fetchHtml(url);
    } catch (e) {
      return new Response(JSON.stringify({ ok: false, error: `Não consegui ler este site: ${(e as Error).message}` }), {
        status: 200, headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const ctx = extractContext(html);
    if (!ctx.visibleText || ctx.visibleText.length < 80) {
      return new Response(JSON.stringify({
        ok: false,
        error: "Site retornou conteúdo vazio (provavelmente SPA sem SSR). Tente a URL de uma página interna como /sobre ou /servicos, ou use o upload de logo manual.",
        empty: true,
      }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
    }

    const system = `Você é um especialista em branding e marketing de conteúdo. Analise o site e extraia o perfil de marca com precisão. Use a função fornecida.
REGRAS DE PALETA:
- Hexes em formato #RRGGBB.
- brand_palette = cores reais detectadas no site (theme-color/CSS).
- instagram_safe_palette = cores OTIMIZADAS para legibilidade em feed Instagram (contraste WCAG AA ≥ 4.5:1 entre bg e text). Use as cores da marca como base mas ajuste luminosidade se necessário.
- Se não houver cores detectáveis, retorne null nas paletas (não invente).`;

    const user = `URL: ${url}
TITLE: ${ctx.title}
META DESCRIPTION: ${ctx.meta}
THEME COLOR: ${ctx.themeColor || "(none)"}
CORES DETECTADAS NO CSS: ${ctx.styleColors.join(", ") || "(none)"}

TEXTO VISÍVEL (3000 chars):
${ctx.visibleText}`;

    let result: AnalyzeResult;
    try {
      result = await callAI(system, user, true);
    } catch (e) {
      const msg = (e as Error).message;
      if (msg === "RATE_LIMIT") return new Response(JSON.stringify({ ok: false, error: "Muitas tentativas. Aguarde alguns minutos." }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
      if (msg === "CREDITS_EXHAUSTED") return new Response(JSON.stringify({ ok: false, error: "Créditos da IA esgotados. Adicione créditos em Settings > Workspace > Usage." }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
      // Failover: safe prompt sem tools
      try {
        const fallbackUser = `Em JSON puro (sem markdown), extraia: niche, voice_tone, target_audience (strings curtas) do site abaixo. Retorne paletas como null.\n${user.slice(0, 1500)}`;
        const fallbackSystem = `Responda APENAS com um JSON válido com as chaves: niche, voice_tone, target_audience, signature_phrases (array vazio), suggested_hashtags (array vazio), local_market (null), brand_palette (null), instagram_safe_palette (null).`;
        result = await callAI(fallbackSystem, fallbackUser, false);
      } catch (e2) {
        return new Response(JSON.stringify({ ok: false, error: `Falha na análise da IA: ${(e2 as Error).message}` }), { status: 200, headers: { ...CORS, "Content-Type": "application/json" } });
      }
    }

    return new Response(JSON.stringify({ ok: true, result }), {
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: (e as Error).message }), {
      status: 200,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
