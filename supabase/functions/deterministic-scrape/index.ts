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

const FETCH_TIMEOUT = 10_000;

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

function extractDeterministicData(html: string, url: string) {
  const meta = (name: string, attr: "name" | "property" = "name"): string => {
    const re = new RegExp(
      `<meta[^>]+${attr}=["']${name}["'][^>]+content=["']([^"']+)["']`,
      "i"
    );
    const m = html.match(re);
    if (m) return decodeEntities(m[1]);
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${name}["']`,
      "i"
    );
    const m2 = html.match(re2);
    return m2 ? decodeEntities(m2[1]) : "";
  };

  const pageTitle = (() => {
    const m = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    return m ? decodeEntities(m[1]).trim() : "";
  })();

  const h1 = (() => {
    const m = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    return m ? decodeEntities(m[1].replace(/<[^>]+>/g, " ")).trim() : "";
  })();

  // Regex para Emails
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = Array.from(new Set(html.match(emailRegex) || []));

  // Regex para Telefones (BR)
  const phoneRegex = /(?:\+?55\s?)?(?:\(?\d{2}\)?\s?)?(?:9\s?)?\d{4}[-\s]?\d{4}/g;
  const phones = Array.from(new Set(html.match(phoneRegex) || []));

  // WhatsApp Links
  const waRegex = /(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com\/send\?phone=)(\d+)/gi;
  const whatsappLinks: string[] = [];
  let waMatch;
  while ((waMatch = waRegex.exec(html)) !== null) {
    whatsappLinks.push(waMatch[0]);
  }

  // Social Links
  const socialPatterns = {
    instagram: /instagram\.com\/[a-zA-Z0-9._-]+/gi,
    facebook: /facebook\.com\/[a-zA-Z0-9._-]+/gi,
    linkedin: /linkedin\.com\/(?:in|company)\/[a-zA-Z0-9._-]+/gi,
    tiktok: /tiktok\.com\/@[a-zA-Z0-9._-]+/gi,
    youtube: /youtube\.com\/(?:c|channel|user)\/[a-zA-Z0-9._-]+/gi,
  };

  const socialLinks: Record<string, string[]> = {};
  for (const [platform, regex] of Object.entries(socialPatterns)) {
    const matches = html.match(regex) || [];
    socialLinks[platform] = Array.from(new Set(matches.map(m => m.startsWith('http') ? m : `https://${m}`)));
  }

  // Images (og:image)
  const ogImage = meta("og:image", "property");

  // Simple address heuristic (looking for CEP or common address terms)
  const addressRegex = /(?:Rua|Av\.|Avenida|Praça|Alameda|Rodovia)\s+[^,<]+,\s*\d+|CEP:\s*\d{5}-\d{3}/gi;
  const possibleAddresses = Array.from(new Set(html.match(addressRegex) || []));

  // Raw text preview (clean HTML tags)
  const rawTextPreview = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 5000);

  return {
    success: true,
    sourceUrl: url,
    extractedAt: new Date().toISOString(),
    businessName: h1 || pageTitle || "Empresa não identificada",
    title: pageTitle,
    description: meta("description") || meta("og:description", "property"),
    ogTitle: meta("og:title", "property"),
    ogDescription: meta("og:description", "property"),
    ogImage,
    h1Principal: h1,
    emails,
    phones,
    whatsappLinks: Array.from(new Set(whatsappLinks)),
    socialLinks,
    possibleAddress: possibleAddresses[0] || null,
    rawTextPreview,
    confidence: emails.length > 0 || phones.length > 0 || whatsappLinks.length > 0 ? 90 : 60,
    warnings: []
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { url, rawText } = await req.json();

    if (rawText) {
      const data = extractDeterministicData(rawText, url || "Texto colado manualmente");
      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!url) {
      throw new Error("URL ou texto bruto é obrigatório");
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT);

    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
        },
      });

      if (!res.ok) {
        return new Response(JSON.stringify({
          success: false,
          code: "SCRAPE_BLOCKED",
          userMessage: `Não foi possível acessar esta página automaticamente (HTTP ${res.status}).`,
          suggestedFix: "Tente copiar e colar o texto da página manualmente ou use outra URL."
        }), {
          status: 200, // Retornamos 200 para tratar o erro no frontend com o objeto JSON
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const html = await res.text();
      const data = extractDeterministicData(html, url);

      return new Response(JSON.stringify(data), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });

    } catch (fetchError) {
      return new Response(JSON.stringify({
        success: false,
        code: "SCRAPE_BLOCKED",
        userMessage: "Não foi possível acessar esta página automaticamente (Timeout ou Erro de Rede).",
        suggestedFix: "Tente copiar e colar o texto da página manualmente ou use outra URL."
      }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    } finally {
      clearTimeout(timeoutId);
    }

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
