import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/**
 * YouTube Collector - Fetches videos related to keywords.
 */
async function fetchYouTube(keywords: string[]) {
  const apiKey = Deno.env.get("YOUTUBE_API_KEY");
  if (!apiKey) return [];

  const query = keywords.slice(0, 3).join(" ");
  const url = `https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(query)}&type=video&maxResults=10&relevanceLanguage=pt&key=${apiKey}`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!data.items) return [];

    return data.items.map((item: any) => ({
      id: item.id.videoId,
      termo: item.snippet.title,
      origem: "youtube",
      contexto: item.snippet.description,
      data: item.snippet.publishedAt,
      url: `https://www.youtube.com/watch?v=${item.id.videoId}`,
      metadata: {
        channel: item.snippet.channelTitle,
        thumbnail: item.snippet.thumbnails?.default?.url
      }
    }));
  } catch (err) {
    console.error("YouTube error:", err);
    return [];
  }
}

/**
 * Reddit Collector - Search for relevant posts.
 */
async function fetchReddit(keywords: string[]) {
  const query = keywords.slice(0, 3).join(" OR ");
  const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&sort=new&limit=10`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Acelera-IA/1.0" }
    });
    const data = await res.json();
    if (!data.data?.children) return [];

    return data.data.children.map((child: any) => ({
      id: child.data.id,
      termo: child.data.title,
      origem: "reddit",
      contexto: child.data.selftext?.slice(0, 200) || child.data.subreddit_name_prefixed,
      data: new Date(child.data.created_utc * 1000).toISOString(),
      url: `https://www.reddit.com${child.data.permalink}`,
      metadata: {
        subreddit: child.data.subreddit,
        ups: child.data.ups,
        num_comments: child.data.num_comments
      }
    }));
  } catch (err) {
    console.error("Reddit error:", err);
    return [];
  }
}

/**
 * Wikimedia/Wikipedia Top Pages - Proxy for public curiosity.
 */
async function fetchWikimedia() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const dateStr = yesterday.toISOString().split('T')[0].replace(/-/g, '/');
  
  const url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/pt.wikipedia/all-access/${dateStr}`;

  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Acelera-IA/1.0" }
    });
    const data = await res.json();
    if (!data.items?.[0]?.articles) return [];

    return data.items[0].articles
      .filter((a: any) => !['Principal', 'Especial:', 'Ficheiro:'].some(p => a.article.includes(p)))
      .slice(0, 20)
      .map((item: any) => ({
        id: `wiki-${item.article}`,
        termo: item.article.replace(/_/g, ' '),
        origem: "wikimedia",
        volume: item.views,
        url: `https://pt.wikipedia.org/wiki/${item.article}`
      }));
  } catch (err) {
    console.error("Wikimedia error:", err);
    return [];
  }
}

/**
 * Stack Exchange Collector - Recurrent doubts in technical niches.
 */
async function fetchStackExchange(keywords: string[]) {
  const query = keywords.slice(0, 3).join(";");
  const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=activity&site=stackoverflow&tagged=${encodeURIComponent(query)}&pagesize=5`;

  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!data.items) return [];

    return data.items.map((item: any) => ({
      id: `stack-${item.question_id}`,
      termo: item.title,
      origem: "stack_exchange",
      contexto: item.tags.join(", "),
      data: new Date(item.creation_date * 1000).toISOString(),
      url: item.link,
      metadata: {
        is_answered: item.is_answered,
        view_count: item.view_count
      }
    }));
  } catch (err) {
    console.error("StackExchange error:", err);
    return [];
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { niche, keywords = [] } = await req.json();
    const effectiveKeywords = keywords.length > 0 ? keywords : [niche].filter(Boolean);

    if (effectiveKeywords.length === 0) {
       return new Response(JSON.stringify({ error: "No keywords or niche provided" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

     // Google Trends RSS (Simulated/Scraped via generic endpoint or specific adapter)
     const tasks = [
       fetchYouTube(effectiveKeywords),
       fetchReddit(effectiveKeywords),
       fetchWikimedia(),
       // Stack Exchange is selective
     ];

    const techKeywords = ['dev', 'saas', 'automação', 'software', 'codigo', 'python', 'javascript', 'it'];
    if (niche && techKeywords.some(tk => niche.toLowerCase().includes(tk))) {
      tasks.push(fetchStackExchange(effectiveKeywords));
    }

    const results = await Promise.all(tasks);
    const flattened = results.flat();

    return new Response(JSON.stringify(flattened), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
