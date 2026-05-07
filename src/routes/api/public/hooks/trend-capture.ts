// Webhook do "cérebro de captura" do Make.com.
// Recebe notícias minadas em portais (InfoMoney, Valor, TechCrunch, Jota, SEJ)
// já com Dopamine Score + sugestão de formato + gancho de Open Loop.
//
// Aceita 1 item ou um array de itens.
// Verifica HMAC SHA-256 do body com MAKE_WEBHOOK_SECRET (mesmo segredo do
// callback de postagem — não exige novos secrets do usuário).
// Faz upsert por (user_id, url_hash) para deduplicar notícias repetidas.
// Itens com URL inválida ou faltando campos críticos são descartados
// silenciosamente (não poluem a vitrine).

import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createHash, createHmac, timingSafeEqual } from "crypto";
 import { z } from "zod";
 import { buildGenerationContext } from "@/lib/generation-context";
 import { ValidationPipeline } from "@/services/trends/ValidationPipeline";

const ItemSchema = z.object({
  user_id: z.string().uuid(),
  title: z.string().min(3).max(500),
  summary: z.string().max(2000).default(""),
  source_name: z.string().min(1).max(100).default("Outros"),
  source_url: z.string().url().max(2000),
  dopamine_score: z.coerce.number().int().min(0).max(100).default(50),
  suggested_format: z.enum(["feed", "reels", "story"]).default("feed"),
  hook_idea: z.string().max(500).default(""),
  keywords: z.array(z.string().min(1).max(60)).max(20).default([]),
  channel_focus: z
    .array(z.enum(["instagram", "facebook", "youtube"]))
    .max(3)
    .default(["instagram"]),
});

const PayloadSchema = z.union([ItemSchema, z.array(ItemSchema).min(1).max(50)]);

function verifySig(secret: string, body: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(body).digest("hex");
  let sigBuf: Buffer;
  try {
    sigBuf = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  const expBuf = Buffer.from(expected, "hex");
  if (sigBuf.length !== expBuf.length) return false;
  try {
    return timingSafeEqual(sigBuf, expBuf);
  } catch {
    return false;
  }
}

function urlHash(rawUrl: string): string {
  // Normaliza URL (sem hash, sem query tracking comum) antes de hashear.
  try {
    const u = new URL(rawUrl);
    u.hash = "";
    ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"].forEach((p) =>
      u.searchParams.delete(p),
    );
    return createHash("sha256").update(u.toString()).digest("hex");
  } catch {
    return createHash("sha256").update(rawUrl).digest("hex");
  }
}

export const Route = createFileRoute("/api/public/hooks/trend-capture")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const SUPABASE_URL = process.env.SUPABASE_URL ?? import.meta.env.VITE_SUPABASE_URL;
        const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
        const MAKE_SECRET = process.env.MAKE_WEBHOOK_SECRET;

        if (!SUPABASE_URL || !SERVICE_KEY || !MAKE_SECRET) {
          return new Response(JSON.stringify({ error: "Server misconfigured" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }

        const rawBody = await request.text();
        const sig = request.headers.get("x-make-signature");

        if (!verifySig(MAKE_SECRET, rawBody, sig)) {
          return new Response(JSON.stringify({ error: "Invalid signature" }), {
            status: 401,
            headers: { "Content-Type": "application/json" },
          });
        }

        let parsed: z.infer<typeof PayloadSchema>;
        try {
          parsed = PayloadSchema.parse(JSON.parse(rawBody));
        } catch (err) {
          return new Response(
            JSON.stringify({ error: "Invalid payload", details: (err as Error).message }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }

        const items = Array.isArray(parsed) ? parsed : [parsed];
        const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
        let inserted = 0;
        let skipped = 0;

         // Group items by user_id to optimize profile fetching
         const userIds = Array.from(new Set(items.map(it => it.user_id)));
         const { data: profiles } = await admin
           .from("user_content_profile")
           .select("*")
           .in("user_id", userIds);
         
         const profileMap = new Map((profiles ?? []).map(p => [p.user_id, p]));
 
         for (const it of items) {
           const hash = urlHash(it.source_url);
           const profile = profileMap.get(it.user_id);
           const ctx = buildGenerationContext(profile);
           
           const validation = ValidationPipeline.validate({
             termo: it.title,
             origem: "trends",
             contexto: it.summary,
             url: it.source_url
           }, ctx);
 
           const analysis_payload = {
             problem: validation.reasons[0] || "Oportunidade de mercado detectada.",
             impact: "Relevância estratégica para o seu nicho.",
             solution: "Produzir conteúdo contextualizado com este sinal.",
             reason: validation.reasons.join(" | "),
             relevance_score: validation.relevance_score,
             compatibility_score: validation.compatibility_score,
             saturation_score: validation.saturation_score,
             dna_filter_status: validation.dna_filter_status,
             matchScore: validation.semanticScore
           };
 
           // If rejected by DNA filter, we might want to skip or mark it
           if (validation.dna_filter_status === 'rejected') {
             skipped += 1;
             continue;
           }
 
          const { error } = await admin
            .from("trend_items")
            .upsert(
              {
                user_id: it.user_id,
                title: it.title.trim(),
                summary: it.summary.trim(),
                source_name: it.source_name.trim(),
                source_url: it.source_url,
                url_hash: hash,
                dopamine_score: it.dopamine_score,
                suggested_format: it.suggested_format,
                hook_idea: it.hook_idea.trim(),
                keywords: it.keywords,
                channel_focus: it.channel_focus,
                 expires_at: expiresAt,
                 analysis_payload,
               },
              { onConflict: "user_id,url_hash", ignoreDuplicates: true },
            )
            .select("id");
          if (error) {
            // Falha silenciosa por item — não derruba o batch inteiro.
            skipped += 1;
          } else {
            inserted += 1;
          }
        }

        // Auto-limpeza oportunista de tendências expiradas (TTL 48h).
        await admin.from("trend_items").delete().lt("expires_at", new Date().toISOString());

        return new Response(JSON.stringify({ ok: true, received: items.length, inserted, skipped }), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
