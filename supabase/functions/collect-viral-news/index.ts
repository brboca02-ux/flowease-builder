import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

 /**
  * Coleta notícias do Google News (RSS para scraping leve)
  */
 async function fetchNews(keywords: string[]) {
   // Use provided keywords or a generic set if none provided
   const searchTerms = keywords.length > 0 ? keywords : ["notícias", "mercado", "tendências"];
   const query = encodeURIComponent(searchTerms.join(" OR "));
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
     const { keywords = [] } = await req.json().catch(() => ({}));
     
     const rawNews = await fetchNews(keywords);
    
    // Retorna para o fluxo de processamento (ViralNewsDetector no frontend ou próxima etapa)
     return new Response(JSON.stringify(rawNews), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
