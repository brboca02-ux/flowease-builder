// Edge function: scrape-trend
// Pipeline em 3 estágios de IA + fallbacks de scraping + score de confiança.
// Streaming via Server-Sent Events:
//   event: stage:fetched     -> { confianca, fonte_extracao, raw }
//   event: stage:extracted   -> { 10 campos do conteúdo capturado }
//   event: stage:analyzed    -> { keywords, ângulo, viral, ideias, emoção }
//   event: stage:generated   -> { 5 títulos, template, rascunho }
//   event: done              -> { from_cache, total_ms, partial }
//   event: error             -> { code, message }

import "https://deno.land/std@0.224.0/dotenv/load.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY")!;
const AI_GATEWAY = "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = "google/gemini-3-flash-preview";

const TIMEOUT_TOTAL = 60_000;
const FETCH_TIMEOUT = 5_000;
const IA_EXTRACT_TIMEOUT = 14_000;
const IA_ANALYZE_TIMEOUT = 12_000;
const IA_GENERATE_TIMEOUT = 13_000;
const HARD_DEADLINE_MS = 50_000;

// ----------------- helpers -----------------

async function urlHashHex(rawUrl: string): Promise<string> {
  let normalized = rawUrl;
  try {
    const u = new URL(rawUrl);
    u.hash = "";
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"].forEach(
      (p) => u.searchParams.delete(p),
    );
    normalized = u.toString();
  } catch {
    // ignore
  }
  const buf = new TextEncoder().encode(normalized);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function fetchWithTimeout(url: string, ms: number): Promise<string> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; TrendScraperBot/1.0; +https://lovable.app)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (text.length > 600_000) return text.slice(0, 600_000);
    return text;
  } finally {
    clearTimeout(id);
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

interface ParseResult {
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogSite: string;
  h1: string;
  paragraphs: string[];
  jsonLd: Record<string, unknown> | null;
  language: string;
  publishedAt: string;
  author: string;
  fullText: string;
}

function parseHtml(html: string): ParseResult {
  // strip tags we don't care about
  const cleaned = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, " ")
    .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, " ")
    .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, " ")
    .replace(/<header\b[^<]*(?:(?!<\/header>)<[^<]*)*<\/header>/gi, " ")
    .replace(/<aside\b[^<]*(?:(?!<\/aside>)<[^<]*)*<\/aside>/gi, " ");

  const meta = (name: string, attr: "name" | "property" = "name"): string => {
    const re = new RegExp(
      `<meta[^>]+${attr}=["']${name}["'][^>]+content=["']([^"']+)["']`,
      "i",
    );
    const m = html.match(re);
    if (m) return decodeEntities(m[1]);
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${name}["']`,
      "i",
    );
    const m2 = html.match(re2);
    return m2 ? decodeEntities(m2[1]) : "";
  };

  const title = (() => {
    const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    return m ? decodeEntities(m[1]).trim() : "";
  })();

  const ogTitle = meta("og:title", "property");
  const ogDescription = meta("og:description", "property");
  const ogSite = meta("og:site_name", "property");
  const description = meta("description") || meta("twitter:description", "name");
  const language =
    (html.match(/<html[^>]+lang=["']([^"']+)["']/i)?.[1] ?? "").slice(0, 10) || "auto";
  const publishedAt = meta("article:published_time", "property") || meta("date") || "";
  const author = meta("author") || meta("article:author", "property") || "";

  const h1 = (() => {
    const m = cleaned.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    if (!m) return "";
    return decodeEntities(m[1].replace(/<[^>]+>/g, " ")).trim();
  })();

  const paragraphs: string[] = [];
  const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let pm: RegExpExecArray | null;
  while ((pm = pRe.exec(cleaned)) !== null && paragraphs.length < 30) {
    const text = decodeEntities(pm[1].replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (text.length >= 40) paragraphs.push(text);
  }

  let jsonLd: Record<string, unknown> | null = null;
  const ldRe = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ldm: RegExpExecArray | null;
  while ((ldm = ldRe.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(ldm[1].trim());
      const pickArticle = (obj: unknown): Record<string, unknown> | null => {
        if (!obj || typeof obj !== "object") return null;
        const o = obj as Record<string, unknown>;
        const t = o["@type"];
        const types = Array.isArray(t) ? t.map(String) : [String(t ?? "")];
        if (types.some((x) => /Article|NewsArticle|BlogPosting/i.test(x))) return o;
        return null;
      };
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of arr) {
        const found = pickArticle(item);
        if (found) {
          jsonLd = found;
          break;
        }
      }
      if (jsonLd) break;
    } catch {
      // ignore malformed JSON-LD
    }
  }

  const fullText = [h1, ...paragraphs].filter(Boolean).join("\n\n").slice(0, 8000);

  return {
    title,
    description,
    ogTitle,
    ogDescription,
    ogSite,
    h1,
    paragraphs,
    jsonLd,
    language,
    publishedAt,
    author,
    fullText,
  };
}

function scoreLocal(p: ParseResult): number {
  let s = 0;
  if (p.title || p.ogTitle) s += 15;
  if (p.h1) s += 10;
  if (p.description || p.ogDescription) s += 15;
  if (p.publishedAt) s += 10;
  if (p.author) s += 5;
  if (p.jsonLd) s += 15;
  if (p.paragraphs.length >= 3) s += 15;
  if (p.paragraphs.length >= 8) s += 10;
  if (p.fullText.length >= 1500) s += 5;
  return Math.min(100, s);
}

// ----------------- AI gateway -----------------

interface ToolDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

async function callAi(
  systemPrompt: string,
  userPrompt: string,
  tool: ToolDef,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  const ctrl = new AbortController();
  const id = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(AI_GATEWAY, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        tools: [{ type: "function", function: tool }],
        tool_choice: { type: "function", function: { name: tool.name } },
      }),
    });
    if (res.status === 429) throw new Error("RATE_LIMIT");
    if (res.status === 402) throw new Error("PAYMENT_REQUIRED");
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      throw new Error(`AI_HTTP_${res.status}:${t.slice(0, 120)}`);
    }
    const data = await res.json();
    const call = data?.choices?.[0]?.message?.tool_calls?.[0];
    if (!call?.function?.arguments) throw new Error("AI_NO_TOOL_CALL");
    return JSON.parse(call.function.arguments) as Record<string, unknown>;
  } finally {
    clearTimeout(id);
  }
}

// ----------------- AI tool schemas -----------------

const TOOL_EXTRACT: ToolDef = {
  name: "extract_trend_info",
  description: "Extrai 10 informações estratégicas do conteúdo de uma página web.",
  parameters: {
    type: "object",
    properties: {
      titulo: { type: "string", description: "Título reescrito, claro e impactante (até 100 chars)" },
      resumo: { type: "string", description: "Resumo objetivo em até 3 linhas (máx 280 chars)" },
      tema: { type: "string", description: "Tema central em 2-5 palavras" },
      categoria: {
        type: "string",
        description: "Uma categoria: finanças, marketing, tecnologia, saúde, educação, política, negócios, lifestyle, esportes, entretenimento, outros",
      },
      data_publicacao: { type: "string", description: "Data ISO ou texto livre, '' se desconhecida" },
      fonte: { type: "string", description: "Nome do veículo/site/autor" },
      url: { type: "string", description: "URL original repetida" },
      entidades: {
        type: "array",
        items: { type: "string" },
        description: "Empresas, pessoas, marcas citadas (máx 8)",
      },
      estatisticas: {
        type: "array",
        items: { type: "string" },
        description: "Números/dados relevantes mencionados (máx 6)",
      },
      destaque: { type: "string", description: "Frase impactante reescrita (máx 200 chars)" },
      confianca_extracao: {
        type: "integer",
        minimum: 0,
        maximum: 100,
        description: "Quão confiante está na qualidade da extração com base no conteúdo recebido",
      },
    },
    required: [
      "titulo",
      "resumo",
      "tema",
      "categoria",
      "data_publicacao",
      "fonte",
      "url",
      "entidades",
      "estatisticas",
      "destaque",
      "confianca_extracao",
    ],
  },
};

const TOOL_ANALYZE: ToolDef = {
  name: "analyze_trend",
  description: "Análise estratégica de uma tendência para conteúdo de redes sociais.",
  parameters: {
    type: "object",
    properties: {
      palavras_chave: {
        type: "array",
        items: { type: "string" },
        description: "5 a 8 palavras-chave SEO/social (sem # nem espaços extras)",
      },
      angulo: {
        type: "string",
        enum: ["polêmico", "educativo", "alerta", "oportunidade"],
      },
      nivel_viral: { type: "string", enum: ["baixo", "médio", "alto"] },
      publico_ideal: { type: "string", description: "Quem é o público-alvo desse conteúdo (1 linha)" },
      insight: { type: "string", description: "Por que isso importa? (insight chave em 1-2 linhas)" },
      emocao_predominante: {
        type: "string",
        enum: ["medo", "desejo", "urgência", "curiosidade"],
      },
      ideias_de_conteudo: {
        type: "array",
        items: { type: "string" },
        description: "3 ideias acionáveis (ex: 'Reels com 3 dados', 'Carrossel passo a passo', 'Story enquete')",
      },
    },
    required: [
      "palavras_chave",
      "angulo",
      "nivel_viral",
      "publico_ideal",
      "insight",
      "emocao_predominante",
      "ideias_de_conteudo",
    ],
  },
};

const TOOL_GENERATE: ToolDef = {
  name: "generate_drafts",
  description: "Gera 5 títulos otimizados e o rascunho final do post para o template escolhido.",
  parameters: {
    type: "object",
    properties: {
      titulos_gerados: {
        type: "array",
        minItems: 5,
        maxItems: 5,
        items: {
          type: "object",
          properties: {
            estilo: {
              type: "string",
              enum: ["viral", "autoridade", "alerta", "oportunidade", "direto"],
            },
            texto: { type: "string", description: "Headline (máx 90 chars)" },
          },
          required: ["estilo", "texto"],
        },
      },
      template_escolhido: {
        type: "string",
        enum: ["educar", "inspirar", "entreter", "convencer", "anunciar"],
      },
      rascunho_post: {
        type: "string",
        description: "Post final pronto: 800-1500 caracteres, com hashtags ao final",
      },
    },
    required: ["titulos_gerados", "template_escolhido", "rascunho_post"],
  },
};

// ----------------- Template playbooks -----------------

const TEMPLATE_PLAYBOOKS: Record<string, string> = {
  educar:
    "Estrutura DIDÁTICA: hook de curiosidade → contextualização rápida → 3 pontos numerados explicando o tema → mini-conclusão prática → CTA 'salve esse post'. Linguagem clara, escaneável.",
  inspirar:
    "Estrutura EMOCIONAL: quebra de padrão (frase forte) → analogia ou mini-história → insight transformador → reflexão final → CTA 'marque alguém que precisa ver'. Linguagem motivacional, sem clichês.",
  entreter:
    "Estrutura LEVE: observação engraçada/irônica sobre o tema → 2 ironias ou comparações inesperadas → punchline → CTA 'comenta aí o que achou'. Tom descontraído, frases curtas.",
  convencer:
    "Estrutura PERSUASIVA: dor amplificada (quem não age perde) → agitação do problema → solução com prova/dado → urgência → CTA forte 'comece hoje / clique no link'. Foco em ação imediata.",
  anunciar:
    "Estrutura NOTÍCIA: headline factual (o que aconteceu) → o que mudou → impacto no público → próximo passo prático → CTA 'leia mais / clique para entender'. Tom de breaking news.",
};

// ----------------- SSE writer -----------------

function makeSse() {
  const enc = new TextEncoder();
  const stream = new TransformStream<Uint8Array, Uint8Array>();
  const writer = stream.writable.getWriter();
  let closed = false;

  async function send(event: string, data: unknown) {
    if (closed) return;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    try {
      await writer.write(enc.encode(payload));
    } catch {
      closed = true;
    }
  }

  async function close() {
    if (closed) return;
    closed = true;
    try {
      await writer.close();
    } catch {
      // ignore
    }
  }

  return { readable: stream.readable, send, close };
}

// ----------------- main handler -----------------

interface ScrapeRequest {
  url: string;
  template?: "educar" | "inspirar" | "entreter" | "convencer" | "anunciar";
  qtd?: number;
  idioma?: string;
  force?: boolean;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let body: ScrapeRequest;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  if (!body.url || typeof body.url !== "string") {
    return new Response(JSON.stringify({ error: "Missing url" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  try {
    new URL(body.url);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid url" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Auth: read user from JWT
  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userRes, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userRes?.user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  const userId = userRes.user.id;
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const sse = makeSse();
  const headers = new Headers({
    ...corsHeaders,
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  const response = new Response(sse.readable, { headers });

  // Run pipeline asynchronously, push events into the SSE stream.
  const start = Date.now();
  const remaining = () => TIMEOUT_TOTAL - (Date.now() - start);

  (async () => {
    try {
      const url = body.url;
      const hash = await urlHashHex(url);
      const lang = body.idioma === "auto" || !body.idioma ? "português" : body.idioma;

      // ---------- Fase 0: cache ----------
      if (!body.force) {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const { data: cached } = await admin
          .from("trend_items")
          .select("id, title, summary, source_name, source_url, keywords, analysis_payload, confianca_extracao, fonte_extracao")
          .eq("user_id", userId)
          .eq("url_hash", hash)
          .gte("created_at", sevenDaysAgo)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const payload = cached?.analysis_payload as Record<string, unknown> | undefined;
        if (cached && payload && payload.rascunho_post) {
          await sse.send("stage:fetched", {
            confianca: cached.confianca_extracao,
            fonte_extracao: "cache",
            from_cache: true,
          });
          await sse.send("stage:extracted", payload.extracted ?? {});
          await sse.send("stage:analyzed", payload.analysis ?? {});
          await sse.send("stage:generated", payload.generation ?? {});
          await sse.send("done", {
            trend_id: cached.id,
            from_cache: true,
            total_ms: Date.now() - start,
            partial: false,
          });
          await sse.close();
          return;
        }
      }

      // ---------- Fase 1: scraping com fallback ----------
      let html = "";
      let parsed: ParseResult | null = null;
      let confianca = 0;
      let fonteExtracao: "html_full" | "og_meta" | "ia_blind" = "html_full";

      try {
        html = await fetchWithTimeout(url, FETCH_TIMEOUT);
        parsed = parseHtml(html);
        confianca = scoreLocal(parsed);
      } catch (e) {
        console.warn("fetch failed", (e as Error).message);
      }

      if (parsed && confianca < 30 && (parsed.ogTitle || parsed.ogDescription)) {
        // fallback 2: só OG tags
        fonteExtracao = "og_meta";
        confianca = Math.max(confianca, 40);
      }
      if (!parsed || confianca < 20) {
        fonteExtracao = "ia_blind";
        confianca = Math.max(confianca, 25);
      }

      await sse.send("stage:fetched", { confianca, fonte_extracao: fonteExtracao, from_cache: false });

      // ---------- Fase 2: IA-1 EXTRAÇÃO ----------
      let extractionInput: string;
      if (fonteExtracao === "ia_blind") {
        extractionInput = `URL: ${url}\n\nNão foi possível extrair conteúdo HTML útil dessa página. Use seu conhecimento sobre essa URL/domínio para inferir o tema, categoria e contexto provável da página. Se for impossível inferir, devolva valores genéricos honestos e confianca_extracao baixa (15-30).`;
      } else if (fonteExtracao === "og_meta" && parsed) {
        extractionInput = [
          `URL: ${url}`,
          `Título da página: ${parsed.title || parsed.ogTitle}`,
          `Meta descrição: ${parsed.description || parsed.ogDescription}`,
          `Site: ${parsed.ogSite}`,
        ].join("\n");
      } else if (parsed) {
        const ld = parsed.jsonLd
          ? `\nDados estruturados (JSON-LD): ${JSON.stringify(parsed.jsonLd).slice(0, 1500)}`
          : "";
        extractionInput = [
          `URL: ${url}`,
          `Título: ${parsed.title}`,
          `H1: ${parsed.h1}`,
          `Meta descrição: ${parsed.description || parsed.ogDescription}`,
          `Site: ${parsed.ogSite}`,
          `Autor: ${parsed.author}`,
          `Publicado em: ${parsed.publishedAt}`,
          `Idioma: ${parsed.language}`,
          `\nConteúdo principal:\n${parsed.fullText}`,
          ld,
        ].join("\n");
      } else {
        extractionInput = `URL: ${url}\nNão foi possível obter HTML.`;
      }

      const extractTimeout = Math.min(IA_EXTRACT_TIMEOUT, Math.max(4_000, remaining() - 25_000));
      const extracted = (await callAi(
        `Você é um analista de conteúdo. Extraia informações estratégicas de páginas web em ${lang}. Reescreva (não copie literal). Seja preciso e factual.`,
        extractionInput,
        TOOL_EXTRACT,
        extractTimeout,
      )) as Record<string, unknown>;

      // garante o url
      extracted.url = url;

      await sse.send("stage:extracted", extracted);

      // Hard-deadline check: se passou de HARD_DEADLINE, ainda assim gera, mas pula análise extra
      const skipAnalyze = remaining() < 18_000;

      // ---------- Fase 3: IA-2 ANÁLISE ----------
      let analysis: Record<string, unknown>;
      if (skipAnalyze) {
        analysis = {
          palavras_chave: (extracted.entidades as string[] | undefined)?.slice(0, 5) ?? [],
          angulo: "educativo",
          nivel_viral: "médio",
          publico_ideal: "Audiência geral interessada no tema.",
          insight: (extracted.destaque as string | undefined) ?? "",
          emocao_predominante: "curiosidade",
          ideias_de_conteudo: [
            "Reels com 3 pontos principais",
            "Carrossel didático em 5 slides",
            "Story com enquete sobre o tema",
          ],
        };
      } else {
        const analyzeTimeout = Math.min(IA_ANALYZE_TIMEOUT, Math.max(4_000, remaining() - 14_000));
        analysis = (await callAi(
          `Você é um estrategista de conteúdo para redes sociais (Instagram/TikTok). Trabalhe sempre em ${lang}.`,
          `Conteúdo extraído:\n${JSON.stringify(extracted, null, 2)}\n\nGere a análise estratégica completa.`,
          TOOL_ANALYZE,
          analyzeTimeout,
        )) as Record<string, unknown>;
      }

      await sse.send("stage:analyzed", analysis);

      // ---------- Fase 4: IA-3 GERAÇÃO ----------
      const tpl = body.template ?? null;
      const playbookText = tpl
        ? `Template ESCOLHIDO pelo usuário: "${tpl}". Use OBRIGATORIAMENTE essa estrutura: ${TEMPLATE_PLAYBOOKS[tpl]}`
        : `Escolha o melhor template entre: educar, inspirar, entreter, convencer, anunciar — baseado no ângulo "${analysis.angulo}" e emoção "${analysis.emocao_predominante}". Estruturas:\n${Object.entries(TEMPLATE_PLAYBOOKS).map(([k, v]) => `- ${k}: ${v}`).join("\n")}`;

      const generateTimeout = Math.min(IA_GENERATE_TIMEOUT, Math.max(5_000, remaining() - 4_000));
      const generation = (await callAi(
        `Você é um copywriter sênior de Instagram em ${lang}. Reescreva sempre — nunca copie literal. Use frases curtas, escaneáveis, com gatilhos emocionais coerentes com o ângulo. Hashtags relevantes ao final.`,
        `Extração:\n${JSON.stringify(extracted, null, 2)}\n\nAnálise:\n${JSON.stringify(analysis, null, 2)}\n\n${playbookText}\n\nGere 5 títulos (1 por estilo: viral, autoridade, alerta, oportunidade, direto) e o rascunho final completo (800-1500 chars, com hashtags).`,
        TOOL_GENERATE,
        generateTimeout,
      )) as Record<string, unknown>;

      await sse.send("stage:generated", generation);

      // ---------- Fase 5: persist + cache ----------
      const finalConfianca =
        typeof extracted.confianca_extracao === "number"
          ? Math.round((extracted.confianca_extracao + confianca) / 2)
          : confianca;

      const keywords = (analysis.palavras_chave as string[] | undefined) ?? [];
      const sourceName =
        (extracted.fonte as string | undefined)?.trim() ||
        parsed?.ogSite ||
        new URL(url).hostname;

      const upsertRow = {
        user_id: userId,
        title: String(extracted.titulo ?? "").slice(0, 500),
        summary: String(extracted.resumo ?? "").slice(0, 2000),
        source_name: sourceName.slice(0, 100),
        source_url: url,
        url_hash: hash,
        dopamine_score:
          analysis.nivel_viral === "alto" ? 85 : analysis.nivel_viral === "médio" ? 60 : 35,
        suggested_format: "feed" as const,
        hook_idea:
          ((generation.titulos_gerados as Array<{ estilo: string; texto: string }> | undefined) ?? [])
            .find((t) => t.estilo === "viral")?.texto?.slice(0, 500) ?? "",
        keywords: keywords.slice(0, 20),
        channel_focus: ["instagram"],
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        analysis_payload: {
          extracted,
          analysis,
          generation,
        },
        confianca_extracao: finalConfianca,
        fonte_extracao: fonteExtracao,
      };

      const { data: trendRow } = await admin
        .from("trend_items")
        .upsert(upsertRow, { onConflict: "user_id,url_hash" })
        .select("id")
        .maybeSingle();

      await sse.send("done", {
        trend_id: trendRow?.id ?? null,
        from_cache: false,
        total_ms: Date.now() - start,
        partial: false,
      });
    } catch (err) {
      const msg = (err as Error).message ?? "unknown";
      let code = "INTERNAL";
      let userMessage = "Erro inesperado ao processar a página.";
      if (msg === "RATE_LIMIT") {
        code = "RATE_LIMIT";
        userMessage = "Muitas requisições à IA — aguarde alguns segundos e tente de novo.";
      } else if (msg === "PAYMENT_REQUIRED") {
        code = "PAYMENT_REQUIRED";
        userMessage = "Créditos de IA esgotados. Adicione créditos no Workspace.";
      } else if (msg.includes("AI_HTTP")) {
        code = "AI_ERROR";
        userMessage = "A IA respondeu com erro. Tente de novo em instantes.";
      } else if (msg.includes("AI_NO_TOOL_CALL")) {
        code = "AI_FORMAT";
        userMessage = "Não foi possível interpretar a resposta da IA. Tente novamente.";
      } else if (msg === "AbortError" || msg.includes("aborted")) {
        code = "TIMEOUT";
        userMessage = "Demorou demais. Tente outra URL ou novamente.";
      }
      console.error("scrape-trend error:", msg);
      await sse.send("error", { code, message: userMessage, raw: msg });
    } finally {
      await sse.close();
    }
  })();

  return response;
});
