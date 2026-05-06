/**
 * Camada de inteligência adaptativa para validação do Acelera IA.
 *
 * Combina:
 *  - Heurística (objetivo, formato, presença de CTA/hashtag, comprimento)
 *  - Histórico interno por usuário (cta_performance, hashtag_performance)
 *  - Feedback manual (thumbs up/down) registrado em draft_variation_feedback
 *
 * Expõe APIs para gerar 2 variações A/B, calcular score de impacto
 * (0–100 + tier Alto/Médio/Baixo) e registrar uso/feedback.
 */
import { supabase } from "@/integrations/supabase/client";
import { suggestCTA, generateHashtags } from "@/lib/creative-analysis";

 export type StrategicObjective = "authority" | "sales" | "social_proof" | "polemic" | "founder_native" | "lifestyle" | "education";
export type ImpactTier = "high" | "medium" | "low";

export interface ImpactScore {
  score: number; // 0..100
  tier: ImpactTier;
  factors: { label: string; weight: number }[];
}

export interface Variant {
  label: "A" | "B";
  content: string;
  impact: ImpactScore;
}

export interface VariantPair {
  type: "cta" | "hashtags";
  a: Variant;
  b: Variant;
}

function tierOf(score: number): ImpactTier {
  if (score >= 75) return "high";
  if (score >= 50) return "medium";
  return "low";
}

function clamp(n: number) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

/* ----------------------- CTA ----------------------- */

function ctaHeuristic(
  text: string,
   objective?: StrategicObjective,
  history?: { thumbs_up: number; thumbs_down: number; used_count: number; avg_post_score: number | null },
): ImpactScore {
  const factors: { label: string; weight: number }[] = [];
  let s = 50;
  factors.push({ label: "Base", weight: 50 });

  if (objective) {
    s += 8;
    factors.push({ label: `Alinhado a objetivo: ${objective}`, weight: 8 });
  }
  if (/[!?🔥💔🚨✨🎯🚀📲💬💾]/.test(text)) {
    s += 6;
    factors.push({ label: "Gatilho emocional/visual", weight: 6 });
  }
  if (/comente|salve|compartilhe|clique|direct|link|chama/i.test(text)) {
    s += 8;
    factors.push({ label: "Verbo de ação claro", weight: 8 });
  }
  if (text.length > 30 && text.length < 120) {
    s += 6;
    factors.push({ label: "Comprimento ideal", weight: 6 });
  }

  if (history) {
    const ratio =
      history.thumbs_up + history.thumbs_down > 0
        ? history.thumbs_up / (history.thumbs_up + history.thumbs_down)
        : 0.5;
    const histBoost = Math.round((ratio - 0.5) * 20);
    s += histBoost;
    if (histBoost !== 0)
      factors.push({
        label: `Histórico do usuário (${history.thumbs_up}👍/${history.thumbs_down}👎)`,
        weight: histBoost,
      });

    if (history.avg_post_score) {
      const sc = Math.round((Number(history.avg_post_score) - 70) / 3);
      s += sc;
      if (sc !== 0) factors.push({ label: "Score médio do post", weight: sc });
    }
  }

  const score = clamp(s);
  return { score, tier: tierOf(score), factors };
}

 const ALT_OBJECTIVES: Partial<Record<StrategicObjective, StrategicObjective>> = {
   authority: "social_proof",
   sales: "polemic",
   social_proof: "authority",
   polemic: "sales",
   founder_native: "authority",
   lifestyle: "authority",
   education: "authority",
 };

 export async function buildCTAVariants(
   copy: string,
   objective?: string,
   userId?: string,
 ): Promise<VariantPair> {
   const aText = suggestCTA(copy, objective as any);
   const altObj = objective && objective in ALT_OBJECTIVES ? ALT_OBJECTIVES[objective as StrategicObjective] : "social_proof";
  let bText = suggestCTA(copy + " ", altObj);
  if (bText === aText) bText = suggestCTA(copy + ".", "polemic");

  let history: Record<string, any> = {};
  if (userId) {
    const { data } = await supabase
      .from("cta_performance")
      .select("cta_text,thumbs_up,thumbs_down,used_count,avg_post_score")
      .eq("user_id", userId)
      .in("cta_text", [aText, bText]);
    for (const row of data || []) history[row.cta_text] = row;
  }

  return {
    type: "cta",
    a: { label: "A", content: aText, impact: ctaHeuristic(aText, objective, history[aText]) },
    b: { label: "B", content: bText, impact: ctaHeuristic(bText, altObj, history[bText]) },
  };
}

/* ----------------------- Hashtags ----------------------- */

function hashtagHeuristic(
  tags: string[],
  history?: { hashtag: string; avg_post_score: number | null; used_count: number }[],
): ImpactScore {
  const factors: { label: string; weight: number }[] = [];
  let s = 50;
  factors.push({ label: "Base", weight: 50 });

  if (tags.length >= 8 && tags.length <= 15) {
    s += 12;
    factors.push({ label: `${tags.length} hashtags (faixa ideal)`, weight: 12 });
  } else {
    s -= 8;
    factors.push({ label: `${tags.length} hashtags fora da faixa 8–15`, weight: -8 });
  }

  const broad = tags.filter((t) => ["#brasil", "#instagram", "#marketing", "#sucesso"].includes(t.toLowerCase())).length;
  const niche = tags.length - broad;
  if (broad > 0 && niche > 0) {
    s += 10;
    factors.push({ label: "Mix volume amplo + nicho", weight: 10 });
  }

  if (history && history.length > 0) {
    const known = history.filter((h) => tags.map((t) => t.toLowerCase()).includes(h.hashtag.toLowerCase()));
    if (known.length) {
      const avg =
        known.reduce((acc, h) => acc + (Number(h.avg_post_score) || 70), 0) / known.length;
      const boost = Math.round((avg - 70) / 2);
      s += boost;
      if (boost !== 0)
        factors.push({ label: `Histórico de ${known.length} hashtags`, weight: boost });
    }
  }

  const score = clamp(s);
  return { score, tier: tierOf(score), factors };
}

export async function buildHashtagVariants(
  copy: string,
  category: string,
  userId?: string,
): Promise<VariantPair> {
  const aTags = generateHashtags(copy, category, true);
  const bTags = generateHashtags(copy, category, false).slice(0, Math.min(12, aTags.length));

  let history: any[] = [];
  if (userId) {
    const all = Array.from(new Set([...aTags, ...bTags])).map((t) => t.replace(/^#/, ""));
    const { data } = await supabase
      .from("hashtag_performance")
      .select("hashtag,avg_post_score,used_count")
      .eq("user_id", userId)
      .in("hashtag", all);
    history = data || [];
  }

  return {
    type: "hashtags",
    a: { label: "A", content: aTags.join(" "), impact: hashtagHeuristic(aTags, history) },
    b: { label: "B", content: bTags.join(" "), impact: hashtagHeuristic(bTags, history) },
  };
}

/* ----------------------- Persistência ----------------------- */

export async function recordCTAUsage(
  userId: string,
  ctaText: string,
  objective: string | undefined,
  postScore?: number,
) {
  if (!userId || !ctaText) return;
  // Upsert manual (count++, avg score)
  const { data: existing } = await supabase
    .from("cta_performance")
    .select("id,used_count,avg_post_score")
    .eq("user_id", userId)
    .eq("cta_text", ctaText)
    .maybeSingle();

  if (existing) {
    const used = (existing.used_count || 0) + 1;
    const newAvg =
      postScore != null
        ? Number(((Number(existing.avg_post_score) || 0) * (used - 1) + postScore) / used).toFixed(2)
        : existing.avg_post_score;
    await supabase
      .from("cta_performance")
      .update({ used_count: used, avg_post_score: newAvg as any, last_used_at: new Date().toISOString() })
      .eq("id", existing.id);
  } else {
    await supabase.from("cta_performance").insert({
      user_id: userId,
      cta_text: ctaText,
      objective: objective || null,
      used_count: 1,
      avg_post_score: postScore ?? null,
      last_used_at: new Date().toISOString(),
    });
  }
}

export async function recordVariationFeedback(args: {
  userId: string;
  draftId: string;
  type: "cta" | "hashtags";
  variant: Variant;
  chosen: boolean;
  thumbs?: 1 | -1;
}) {
  const { userId, draftId, type, variant, chosen, thumbs } = args;
  if (!userId) return;
  await supabase.from("draft_variation_feedback").insert({
    user_id: userId,
    draft_id: draftId,
    suggestion_type: type,
    variant_label: variant.label,
    variant_content: variant.content,
    chosen,
    thumbs: thumbs ?? null,
    impact_score: variant.impact.score,
  });

  // Thumbs também alimenta cta_performance
  if (type === "cta" && thumbs != null) {
    const { data: existing } = await supabase
      .from("cta_performance")
      .select("id,thumbs_up,thumbs_down")
      .eq("user_id", userId)
      .eq("cta_text", variant.content)
      .maybeSingle();
    if (existing) {
      await supabase
        .from("cta_performance")
        .update({
          thumbs_up: (existing.thumbs_up || 0) + (thumbs === 1 ? 1 : 0),
          thumbs_down: (existing.thumbs_down || 0) + (thumbs === -1 ? 1 : 0),
        })
        .eq("id", existing.id);
    } else {
      await supabase.from("cta_performance").insert({
        user_id: userId,
        cta_text: variant.content,
        thumbs_up: thumbs === 1 ? 1 : 0,
        thumbs_down: thumbs === -1 ? 1 : 0,
      });
    }
  }
}

/* ----------------------- UI helpers ----------------------- */

export function tierClasses(tier: ImpactTier) {
  if (tier === "high") return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
  if (tier === "medium") return "bg-amber-500/20 text-amber-300 border-amber-500/30";
  return "bg-rose-500/20 text-rose-300 border-rose-500/30";
}

export function tierLabel(tier: ImpactTier) {
  return tier === "high" ? "Alto" : tier === "medium" ? "Médio" : "Baixo";
}