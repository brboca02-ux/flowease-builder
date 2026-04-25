import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Palavras-chave para filtragem e tagueamento
const RELEVANT_KEYWORDS = [
  "bloqueio judicial", "penhora", "dividas", "inadimplencia", "juros abusivos",
  "bancos", "cartao de credito", "financiamento", "score", "spc", "serasa",
  "renegociacao", "superendividamento", "direito do consumidor", "limpa nome",
  "sisbajud", "bacenjud", "nome sujo"
];

const TAG_MAPPING: Record<string, string[]> = {
  "bloqueio_judicial": ["bloqueio", "sisbajud", "bacenjud", "bloqueada"],
  "penhora": ["penhora", "bens", "imovel", "veiculo"],
  "juros_abusivos": ["juros", "abusivo", "taxa", "revisional"],
  "negativacao": ["nome sujo", "negativado", "protesto"],
  "score": ["score", "pontuacao"],
  "spc_serasa": ["spc", "serasa", "boavista"],
  "renegociacao": ["renegociar", "acordo", "desconto"],
  "limpeza_nome": ["limpar nome", "reabilitacao", "limpa nome"]
};

/**
 * Coleta notícias do Google News (RSS para scraping leve)
 */
async function fetchNews() {
  const query = encodeURIComponent(RELEVANT_KEYWORDS.join(" OR "));
  const url = `https://news.google.com/rss/search?q=${query}&hl=pt-BR&gl=BR&ceid=BR:pt-150`;
  
  const response = await fetch(url);
  const xml = await response.text();
  
  const items: any[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
  
  for (const match of itemMatches) {
    const content = match[1];
    const title = content.match(/<title>(.*?)<\/title>/)?.[1] || "";
    const link = content.match(/<link>(.*?)<\/link>/)?.[1] || "";
    const pubDate = content.match(/<pubDate>(.*?)<\/pubDate>/)?.[1] || "";
    const description = content.match(/<description>(.*?)<\/description>/)?.[1] || "";
    
    items.push({
      id: crypto.randomUUID(),
      title: decodeHtmlEntities(title.split(" - ")[0]),
      summary: decodeHtmlEntities(description.replace(/<[^>]*>/g, "")),
      url: link,
      source: title.split(" - ").pop() || "Google News",
      publishedAt: new Date(pubDate).toISOString(),
    });

    if (items.length >= 50) break;
  }
  
  return items;
}

function decodeHtmlEntities(text: string) {
  return text.replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
}

/**
 * Filtra notícias relevantes
 */
function filterRelevantNews(news: any[]) {
  return news.filter(n => {
    const text = (n.title + " " + (n.summary || "")).toLowerCase();
    return RELEVANT_KEYWORDS.some(kw => text.includes(kw));
  });
}

/**
 * Adiciona tags automáticas
 */
function tagNews(item: any) {
  const tags = new Set<string>();
  const text = (item.title + " " + (item.summary || "")).toLowerCase();
  
  for (const [tag, keywords] of Object.entries(TAG_MAPPING)) {
    if (keywords.some(kw => text.includes(kw))) {
      tags.add(tag);
    }
  }
  
  return { ...item, tags: Array.from(tags) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const rawNews = await fetchNews();
    const relevantNews = filterRelevantNews(rawNews);
    const taggedNews = relevantNews.map(tagNews);
    
    // Retorna para o fluxo de processamento (ViralNewsDetector no frontend ou próxima etapa)
    return new Response(JSON.stringify(taggedNews), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
