// Edge function: scrape-trend
// Pipeline em 3 estágios de IA + fallbacks de scraping + score de confiança.
// Refatoração DSV: orientação por palavras-chave configuráveis ("tags de
// monitoramento") + 10 insights ancorados na dor + títulos com keyword
// obrigatória.
//
// Streaming via Server-Sent Events:
//   event: stage:fetched     -> { confianca, fonte_extracao, raw, keyword_intel }
//   event: stage:extracted   -> { 10 campos do conteúdo capturado + dores }
//   event: stage:analyzed    -> { palavras-chave, ângulo, viral, 10 insights DSV }
//   event: stage:generated   -> { 5 títulos, template, rascunho }
//   event: done              -> { from_cache, total_ms, partial, keyword_intel }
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
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const AI_GATEWAY = GEMINI_API_KEY 
  ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
  : "https://ai.gateway.lovable.dev/v1/chat/completions";
const MODEL = GEMINI_API_KEY ? "gemini-2.0-flash" : "google/gemini-2.0-flash";

const TIMEOUT_TOTAL = 60_000;
const FETCH_TIMEOUT = 5_000;
const IA_EXTRACT_TIMEOUT = 14_000;
const IA_ANALYZE_TIMEOUT = 12_000;
const IA_GENERATE_TIMEOUT = 13_000;

// ----------------- DSV defaults -----------------

const DSV_DEFAULT_KEYWORDS = [
  "bloqueio judicial",
  "penhora",
  "juros abusivos",
  "lei do superendividamento",
  "negativacao",
  "score",
  "spc",
  "serasa",
  "consulta cpf",
  "renegociacao",
  "limpeza de nome",
  "regularizacao",
  "acordo",
  "recuperacao financeira",
];

// Sinônimos detectáveis no texto, mapeados para a keyword canônica.
const KEYWORD_SYNONYMS: Record<string, RegExp[]> = {
  "bloqueio judicial": [/bloqueio judicial/i, /penhora online/i, /sisbajud/i, /bacenjud/i],
  penhora: [/penhora/i, /penhorad[oa]/i],
  "juros abusivos": [/juros abusiv/i, /juros altos/i, /taxas abusiv/i],
  "lei do superendividamento": [/superendivid/i, /lei 14\.?181/i, /14181/],
  negativacao: [/negativ/i, /nome sujo/i, /nome negativ/i, /protesto/i],
  score: [/\bscore\b/i, /pontua[cç][aã]o de cr[eé]dito/i],
  spc: [/\bspc\b/i],
  serasa: [/serasa/i],
  "consulta cpf": [/consulta(?:\s+do)?\s+cpf/i, /cpf bloqueado/i, /cpf restrito/i],
  renegociacao: [/renegoci/i, /renegociar d[ií]vida/i, /repactua/i],
  "limpeza de nome": [/limpeza de nome/i, /limpar (?:o )?nome/i, /nome limpo/i],
  regularizacao: [/regulariza/i, /regularizar (?:o )?cpf/i],
  acordo: [/\bacordo\b/i, /acordo extrajudicial/i],
  "recuperacao financeira": [/recupera[cç][aã]o financeira/i, /sair do vermelho/i, /reabilita[cç][aã]o financeira/i],
};

function sanitizeKeywordList(input: unknown): string[] {
  if (!Array.isArray(input)) return [...DSV_DEFAULT_KEYWORDS];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of input) {
    if (typeof item !== "string") continue;
    const norm = item
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9 ]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 32);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(norm);
    if (out.length >= 30) break;
  }
  return out.length >= 1 ? out : [...DSV_DEFAULT_KEYWORDS];
}

interface KeywordIntel {
  alvo: string[];
  matched: string[];
  hits: Record<string, number>;
  dor_dominante: string | null;
}

function detectKeywordHits(corpus: string, keywords: string[]): KeywordIntel {
  const hits: Record<string, number> = {};
  const matched: string[] = [];
  for (const kw of keywords) {
    const regexes = KEYWORD_SYNONYMS[kw] ?? [
      new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
    ];
    let count = 0;
    for (const re of regexes) {
      const matches = corpus.match(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"));
      if (matches) count += matches.length;
    }
    if (count > 0) {
      hits[kw] = count;
      matched.push(kw);
    }
  }
  let dor_dominante: string | null = null;
  let max = 0;
  for (const [kw, n] of Object.entries(hits)) {
    if (n > max) {
      max = n;
      dor_dominante = kw;
    }
  }
  return { alvo: keywords, matched, hits, dor_dominante };
}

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

function stripAccents(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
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
        Authorization: `Bearer ${GEMINI_API_KEY || LOVABLE_API_KEY}`,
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
  description:
    "Extrai informações estratégicas + DORES detectadas com EVIDÊNCIAS reais para a estratégia DSV (recuperação de crédito).",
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
      tags_analisadas: {
        type: "array",
        items: {
          type: "object",
          properties: {
            tag: { type: "string", description: "Tag da lista KEYWORDS_ALVO" },
            confidence: { type: "number", description: "Confiança de 0 a 1" },
            evidence: { type: "string", description: "Trecho REAL e literal do texto que comprova a tag" }
          },
          required: ["tag", "confidence", "evidence"]
        },
        description: "Análise detalhada das tags com evidências literais. NÃO inclua tags sem evidência clara no texto."
      },
      risco_se_pagar_banco_direto: {
        type: "string",
        description:
          "Frase factual e específica explicando o que o devedor PERDE se pagar o banco direto sem passar pela DSV antes (ex.: mantém juros, score não recupera, novo bloqueio).",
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
      "tags_analisadas",
      "risco_se_pagar_banco_direto",
    ],
  },
};

const TOOL_ANALYZE: ToolDef = {
  name: "analyze_trend",
  description:
    "Análise estratégica DSV: insights, ângulo e nível de consciência baseados nas dores detectadas.",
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
        enum: ["medo", "urgência", "oportunidade", "educativo", "alerta", "polêmico"],
      },
      nivel_consciencia: {
        type: "string",
        enum: ["inconsciente", "consciente_problema", "consciente_solucao", "consciente_produto", "totalmente_consciente"],
        description: "Nível de consciência do público de Eugene Schwartz."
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
        description: "3 ideias acionáveis de formato (ex: Reels, Carrossel, Story)",
      },
      insights_dsv: {
        type: "array",
        minItems: 10,
        maxItems: 10,
        description:
          "EXATAMENTE 10 insights estratégicos ancorados no texto.",
        items: {
          type: "object",
          properties: {
            fato: {
              type: "string",
              description: "Fato concreto da matéria (até 180 chars).",
            },
            dor_relacionada: {
              type: "string",
              description:
                "Uma das KEYWORDS_ALVO.",
            },
            por_que_dsv_antes: {
              type: "string",
              description:
                "Frase específica explicando por que agir com a DSV ANTES de pagar o banco.",
            },
            gatilho_emocional: {
              type: "string",
              enum: ["medo", "urgência", "esperança", "indignação", "alívio"],
            },
          },
          required: ["fato", "dor_relacionada", "por_que_dsv_antes", "gatilho_emocional"],
        },
      },
    },
    required: [
      "palavras_chave",
      "angulo",
      "nivel_consciencia",
      "nivel_viral",
      "publico_ideal",
      "insight",
      "emocao_predominante",
      "ideias_de_conteudo",
      "insights_dsv",
    ],
  },
};

const TOOL_GENERATE: ToolDef = {
  name: "generate_drafts",
  description:
    "Gera 5 títulos otimizados (cada um carregando UMA keyword de dor obrigatoriamente) + rascunho final.",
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
            texto: { type: "string", description: "Headline (máx 90 chars). DEVE conter literalmente uma KEYWORD_DE_DOR." },
            keyword_usada: {
              type: "string",
              description: "Qual KEYWORD_DE_DOR (uma das dores_detectadas) foi inserida no título.",
            },
          },
          required: ["estilo", "texto", "keyword_usada"],
        },
      },
      template_escolhido: {
        type: "string",
        enum: ["educar", "inspirar", "entreter", "convencer", "anunciar"],
      },
      rascunho_post: {
        type: "string",
        description:
          "Post final pronto: 800-1500 caracteres. Posiciona a DSV como passo OBRIGATÓRIO antes de pagar o banco. Hashtags ao final.",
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

// ----------------- Validação / patch de títulos -----------------

interface RawTitle {
  estilo: string;
  texto: string;
  keyword_usada?: string;
}

function titleHasKeyword(text: string, keywords: string[]): string | null {
  const norm = stripAccents(text);
  for (const kw of keywords) {
    const kwNorm = stripAccents(kw);
    if (kwNorm && norm.includes(kwNorm)) return kw;
    const synonyms = KEYWORD_SYNONYMS[kw] ?? [];
    for (const re of synonyms) {
      if (re.test(text)) return kw;
    }
  }
  return null;
}

function patchTitlesWithKeywords(
  titles: RawTitle[],
  doresDetectadas: string[],
): { titles: RawTitle[]; allValid: boolean } {
  if (doresDetectadas.length === 0) return { titles, allValid: true };
  const out: RawTitle[] = [];
  let allValid = true;
  for (let i = 0; i < titles.length; i++) {
    const t = titles[i];
    const found = titleHasKeyword(t.texto, doresDetectadas);
    if (found) {
      out.push({ ...t, keyword_usada: t.keyword_usada || found });
    } else {
      allValid = false;
      const kw = doresDetectadas[i % doresDetectadas.length];
      const label = kw.charAt(0).toUpperCase() + kw.slice(1);
      out.push({
        ...t,
        texto: `${label}: ${t.texto}`.slice(0, 110),
        keyword_usada: kw,
      });
    }
  }
  return { titles: out, allValid };
}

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
  url?: string;
  rawText?: string;
  template?: "educar" | "inspirar" | "entreter" | "convencer" | "anunciar";
  qtd?: number;
  idioma?: string;
  force?: boolean;
  keywords_alvo?: string[];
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

  if (!body.url && !body.rawText) {
    return new Response(JSON.stringify({ error: "Missing url or rawText" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  if (body.url) {
    try {
      new URL(body.url);
    } catch {
      return new Response(JSON.stringify({ error: "Invalid url" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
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
      const url = body.url || "";
      const rawText = body.rawText || "";
      const hash = url ? await urlHashHex(url) : `text-${Date.now()}`;
      const lang = body.idioma === "auto" || !body.idioma ? "português" : body.idioma;
      const keywordsAlvo = sanitizeKeywordList(body.keywords_alvo);

      // ---------- Fase 0: cache ----------
      // Cache leva keywords em conta: chaves diferentes geram resultados diferentes.
      const keywordsKey = keywordsAlvo.slice().sort().join("|");
      if (!body.force && url) {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const { data: cached } = await admin
          .from("trend_items")
          .select(
            "id, title, summary, source_name, source_url, keywords, analysis_payload, confianca_extracao, fonte_extracao",
          )
          .eq("user_id", userId)
          .eq("url_hash", hash)
          .gte("created_at", sevenDaysAgo)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        const payload = cached?.analysis_payload as Record<string, unknown> | undefined;
        const cachedIntel = payload?.keyword_intel as KeywordIntel | undefined;
        const cachedKey = cachedIntel?.alvo?.slice().sort().join("|") ?? "";
        if (
          cached &&
          payload &&
          payload.rascunho_post !== undefined &&
          payload.generation &&
          cachedKey === keywordsKey
        ) {
          await sse.send("stage:fetched", {
            confianca: cached.confianca_extracao,
            fonte_extracao: "cache",
            from_cache: true,
            keyword_intel: cachedIntel ?? null,
          });
          await sse.send("stage:extracted", payload.extracted ?? {});
          await sse.send("stage:analyzed", payload.analysis ?? {});
          await sse.send("stage:generated", payload.generation ?? {});
          await sse.send("done", {
            trend_id: cached.id,
            from_cache: true,
            total_ms: Date.now() - start,
            partial: false,
            keyword_intel: cachedIntel ?? null,
          });
          await sse.close();
          return;
        }
      }

      // ---------- Fase 1: scraping com fallback ----------
      let html = "";
      let parsed: ParseResult | null = null;
      let confianca = 0;
      let fonteExtracao: "html_full" | "og_meta" | "ia_blind" | "raw_text" = "html_full";

      if (rawText) {
        fonteExtracao = "raw_text";
        parsed = {
          title: "Análise de Texto Manual",
          description: rawText.slice(0, 200),
          ogTitle: "",
          ogDescription: "",
          ogSite: "Entrada Manual",
          h1: "",
          paragraphs: [rawText.slice(0, 1000)],
          jsonLd: null,
          language: "pt-BR",
          publishedAt: new Date().toISOString(),
          author: "Usuário",
          fullText: rawText,
        };
        confianca = 100;
      } else {
        try {
          html = await fetchWithTimeout(url, FETCH_TIMEOUT);
          parsed = parseHtml(html);
          confianca = scoreLocal(parsed);
        } catch (e) {
          console.warn("fetch failed", (e as Error).message);
        }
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

      // ---------- Detecção local de keywords ----------
      const corpus = [
        parsed?.title ?? "",
        parsed?.h1 ?? "",
        parsed?.description ?? "",
        parsed?.ogTitle ?? "",
        parsed?.ogDescription ?? "",
        parsed?.fullText ?? "",
      ].join("\n");
      const keywordIntel = detectKeywordHits(corpus, keywordsAlvo);
      // Boost de confiança quando há ≥2 dores detectadas localmente.
      if (keywordIntel.matched.length >= 2) {
        confianca = Math.min(100, confianca + 10);
      }

      await sse.send("stage:fetched", {
        confianca,
        fonte_extracao: fonteExtracao,
        from_cache: false,
        keyword_intel: keywordIntel,
      });

      // ---------- Fase 2: IA-1 EXTRAÇÃO ----------
      const keywordsAlvoStr = keywordsAlvo.join(", ");
      const matchedStr = keywordIntel.matched.join(", ") || "(nenhuma detectada localmente)";

      let extractionInput: string;
      const dsvHeader = [
        `OBJETIVO: Identificar quais das dores abaixo estão presentes no texto, priorizando as selecionadas.`,
        `REGRAS CRÍTICAS:`,
        `1. NÃO inventar dores. Cada tag DEVE ter uma evidência literal (trecho real do texto).`,
        `2. Se uma tag não aparecer claramente com evidência textual, IGNORE-A.`,
        `3. Atribua confidence (0 a 1) baseado na clareza da evidência.`,
        `4. Sua função é INTERPRETAR e EVIDENCIAR, nunca fabricar contexto.`,
        `TAGS SELECIONADAS PELO USUÁRIO (KEYWORDS_ALVO): ${keywordsAlvoStr}.`,
        `Detecção local de regex/frequência (pré-score): ${matchedStr}.`,
      ].join("\n");

      if (fonteExtracao === "ia_blind") {
        extractionInput = `${dsvHeader}\n\nURL: ${url}\n\nNão foi possível extrair conteúdo HTML útil. Use seu conhecimento sobre essa URL/domínio para inferir tema e contexto. Se for impossível, devolva valores genéricos honestos com confianca_extracao baixa (15-30) e dores_detectadas vazia.`;
      } else if (fonteExtracao === "og_meta" && parsed) {
        extractionInput = [
          dsvHeader,
          "",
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
          dsvHeader,
          "",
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
        extractionInput = `${dsvHeader}\n\nURL: ${url}\nNão foi possível obter HTML.`;
      }

      const extractTimeout = Math.min(IA_EXTRACT_TIMEOUT, Math.max(4_000, remaining() - 25_000));
      const extracted = (await callAi(
        `Você é um analista de conteúdo da DSV Soluções (recuperação de crédito). Extraia informações estratégicas em ${lang}, sempre destacando dores financeiras (bloqueio, penhora, juros, score, negativação, renegociação, limpeza de nome). Reescreva, não copie literal.`,
        extractionInput,
        TOOL_EXTRACT,
        extractTimeout,
      )) as Record<string, unknown>;

      // garante o url
      extracted.url = url;

      // Se a IA listou poucas dores mas a detecção local achou mais, complementa.
      const aiDores = Array.isArray(extracted.dores_detectadas)
        ? (extracted.dores_detectadas as string[]).map((s) => stripAccents(String(s)))
        : [];
      const finalDores: string[] = [];
      const seenDores = new Set<string>();
      const tagsAnalisadas = Array.isArray(extracted.tags_analisadas)
        ? extracted.tags_analisadas as Array<{tag: string, confidence: number, evidence: string}>
        : [];
      
      const finalDores: string[] = [];
      const seenDores = new Set<string>();
      
      for (const item of tagsAnalisadas) {
        if (item.confidence < 0.4 || !item.evidence) continue;
        const norm = stripAccents(String(item.tag));
        const canonical = keywordsAlvo.find((kw) => stripAccents(kw) === norm);
        if (canonical && !seenDores.has(norm)) {
          seenDores.add(norm);
          finalDores.push(canonical);
        }
      }
      
      // Fallback para detecção local se a IA falhou mas temos hits fortes de regex
      if (finalDores.length === 0) {
        for (const kw of keywordIntel.matched) {
          if ((keywordIntel.hits[kw] || 0) >= 2) {
             finalDores.push(kw);
          }
        }
      }

      extracted.dores_detectadas = finalDores;
      extracted.tags_analisadas = tagsAnalisadas.filter(t => finalDores.includes(t.tag));

      await sse.send("stage:extracted", extracted);

      // Hard-deadline check
      const skipAnalyze = remaining() < 18_000;

      // ---------- Fase 3: IA-2 ANÁLISE ----------
      let analysis: Record<string, unknown>;
      if (skipAnalyze) {
        const fallbackInsights = Array.from({ length: 10 }).map((_, i) => {
          const dor = finalDores[i % Math.max(1, finalDores.length)] ?? "negativacao";
          return {
            fato: (extracted.destaque as string | undefined) || `Ponto ${i + 1} da matéria`,
            dor_relacionada: dor,
            por_que_dsv_antes: `Pagar direto o banco sem a DSV mantém os juros e não recupera o score — a DSV negocia ANTES e protege o CPF da próxima cobrança ligada a ${dor}.`,
            gatilho_emocional: i % 2 === 0 ? "urgência" : "medo",
          };
        });
        analysis = {
          palavras_chave: finalDores.slice(0, 8).length > 0 ? finalDores.slice(0, 8) : keywordsAlvo.slice(0, 8),
          angulo: "alerta",
          nivel_viral: "médio",
          publico_ideal: "Pessoas endividadas que pensam em pagar o banco sem orientação.",
          insight: (extracted.destaque as string | undefined) ?? "",
          emocao_predominante: "urgência",
          ideias_de_conteudo: [
            "Reels com 3 erros de quem paga o banco direto",
            "Carrossel: passo a passo da renegociação correta",
            "Story enquete: 'Você já pensou em quitar tudo de uma vez?'",
          ],
          insights_dsv: fallbackInsights,
        };
      } else {
        const analyzeTimeout = Math.min(IA_ANALYZE_TIMEOUT, Math.max(4_000, remaining() - 14_000));
        const analyzeInput = [
          `KEYWORDS_ALVO: ${keywordsAlvoStr}`,
          `DORES_DETECTADAS: ${finalDores.join(", ") || "(nenhuma)"}`,
          "",
          "REGRAS DOS 10 INSIGHTS:",
          "1) Cada insight conecta um FATO da matéria a UMA dor da lista DORES_DETECTADAS (ou KEYWORDS_ALVO se DORES_DETECTADAS estiver vazio).",
          "2) Cada insight DEVE explicitar por que o devedor precisa procurar a DSV ANTES de fechar acordo / pagar o banco direto. Use consequências concretas: juros mantidos, score travado, novo bloqueio judicial, perda do desconto correto, renegociação amarrada, etc.",
          "3) Distribua os 5 gatilhos emocionais (medo, urgência, esperança, indignação, alívio) entre os 10 insights.",
          "",
          `Conteúdo extraído:\n${JSON.stringify(extracted, null, 2)}`,
        ].join("\n");

        analysis = (await callAi(
          `Você é o estrategista de conteúdo da DSV Soluções (recuperação de crédito). Trabalhe em ${lang}. A DSV NUNCA é apresentada como opcional: é o passo OBRIGATÓRIO antes do devedor pagar o banco.`,
          analyzeInput,
          TOOL_ANALYZE,
          analyzeTimeout,
        )) as Record<string, unknown>;
      }

      // Garante 10 insights mesmo se a IA devolveu menos.
      const aiInsights = Array.isArray(analysis.insights_dsv)
        ? (analysis.insights_dsv as Array<Record<string, unknown>>)
        : [];
      if (aiInsights.length < 10) {
        const baseDor = finalDores[0] ?? keywordsAlvo[0] ?? "negativacao";
        while (aiInsights.length < 10) {
          aiInsights.push({
            fato: (extracted.destaque as string | undefined) ?? "Ponto de atenção da matéria",
            dor_relacionada: finalDores[aiInsights.length % Math.max(1, finalDores.length)] ?? baseDor,
            por_que_dsv_antes:
              "Pagar o banco direto sem passar pela DSV antes mantém juros e mantém o nome exposto — a DSV negocia primeiro para garantir desconto real e proteção do CPF.",
            gatilho_emocional:
              ["medo", "urgência", "esperança", "indignação", "alívio"][aiInsights.length % 5],
          });
        }
        analysis.insights_dsv = aiInsights.slice(0, 10);
      }

      await sse.send("stage:analyzed", analysis);

      // ---------- Fase 4: IA-3 GERAÇÃO ----------
      const tpl = body.template ?? null;
      const playbookText = tpl
        ? `Template ESCOLHIDO pelo usuário: "${tpl}". Use OBRIGATORIAMENTE essa estrutura: ${TEMPLATE_PLAYBOOKS[tpl]}`
        : `Escolha o melhor template entre: educar, inspirar, entreter, convencer, anunciar — baseado no ângulo "${analysis.angulo}" e emoção "${analysis.emocao_predominante}". Estruturas:\n${Object.entries(TEMPLATE_PLAYBOOKS).map(([k, v]) => `- ${k}: ${v}`).join("\n")}`;

      const generateTimeout = Math.min(IA_GENERATE_TIMEOUT, Math.max(5_000, remaining() - 4_000));
      const doresParaTitulo = finalDores.length > 0 ? finalDores : keywordsAlvo.slice(0, 5);
      const generationPrompt = [
        `KEYWORDS_DE_DOR (escolha UMA por título e coloque LITERALMENTE no texto): ${doresParaTitulo.join(", ")}`,
        "",
        `Extração:\n${JSON.stringify(extracted, null, 2)}`,
        "",
        `Análise (com 10 insights DSV):\n${JSON.stringify(analysis, null, 2)}`,
        "",
        playbookText,
        "",
        "REGRAS OBRIGATÓRIAS:",
        "1) Cada um dos 5 títulos DEVE conter LITERALMENTE pelo menos uma KEYWORD_DE_DOR no texto.",
        "2) Devolva qual keyword foi usada em 'keyword_usada'.",
        "3) O rascunho_post DEVE posicionar a DSV como passo OBRIGATÓRIO antes de o devedor pagar o banco.",
        "4) Inclua 1-2 dos 10 insights_dsv no corpo do post.",
      ].join("\n");

      let generation = (await callAi(
        `Você é copywriter sênior de Instagram da DSV Soluções, em ${lang}. Frases curtas, escaneáveis. Hashtags relevantes ao final. NUNCA omita a DSV — ela aparece SEMPRE como passo prévio obrigatório ao pagamento ao banco.`,
        generationPrompt,
        TOOL_GENERATE,
        generateTimeout,
      )) as Record<string, unknown>;

      // Validação de keyword obrigatória nos títulos.
      let titulos = (generation.titulos_gerados as RawTitle[] | undefined) ?? [];
      let { titles: patched, allValid } = patchTitlesWithKeywords(titulos, doresParaTitulo);
      if (!allValid && remaining() > 7_000) {
        // Retry: pede novamente reforçando a obrigatoriedade.
        try {
          const retryTimeout = Math.min(8_000, Math.max(4_000, remaining() - 4_000));
          const retry = (await callAi(
            `Você é copywriter sênior de Instagram da DSV Soluções em ${lang}. ATENÇÃO MÁXIMA: cada título DEVE conter literalmente uma das palavras: ${doresParaTitulo.join(", ")}.`,
            generationPrompt + "\n\nO rascunho gerado anteriormente NÃO obedeceu à regra 1. Reescreva os 5 títulos garantindo a presença literal da keyword.",
            TOOL_GENERATE,
            retryTimeout,
          )) as Record<string, unknown>;
          const retryTitulos = (retry.titulos_gerados as RawTitle[] | undefined) ?? [];
          const { titles: retryPatched } = patchTitlesWithKeywords(retryTitulos, doresParaTitulo);
          generation = { ...retry, rascunho_post: retry.rascunho_post ?? generation.rascunho_post };
          patched = retryPatched;
        } catch (e) {
          console.warn("retry generate failed:", (e as Error).message);
        }
      }
      generation.titulos_gerados = patched;
      titulos = patched;

      await sse.send("stage:generated", generation);

      // ---------- Fase 5: persist + cache ----------
      const finalConfianca =
        typeof extracted.confianca_extracao === "number"
          ? Math.round((extracted.confianca_extracao + confianca) / 2)
          : confianca;

      const palavrasChave = (analysis.palavras_chave as string[] | undefined) ?? [];
      const dedupKeywords = Array.from(
        new Set([...palavrasChave, ...finalDores].map((s) => String(s).trim()).filter(Boolean)),
      ).slice(0, 20);

      const sourceName =
        (extracted.fonte as string | undefined)?.trim() ||
        parsed?.ogSite ||
        new URL(url).hostname;

      const upsertRow = {
        user_id: userId,
        title: String(extracted.titulo ?? "").slice(0, 500),
        summary: String(extracted.resumo ?? "").slice(0, 2000),
        source_name: sourceName.slice(0, 100),
        source_url: url || "manual",
        url_hash: hash,
        raw_text: rawText,
        dores_selecionadas: keywordsAlvo,
        original_content: parsed?.fullText || rawText,
        dopamine_score:
          analysis.nivel_viral === "alto" ? 85 : analysis.nivel_viral === "médio" ? 60 : 35,
        suggested_format: "feed" as const,
        hook_idea:
          (titulos.find((t) => t.estilo === "viral")?.texto?.slice(0, 500)) ?? "",
        keywords: dedupKeywords,
        channel_focus: ["instagram"],
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        analysis_payload: {
          extracted,
          analysis,
          generation,
          keyword_intel: keywordIntel,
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
        keyword_intel: keywordIntel,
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
