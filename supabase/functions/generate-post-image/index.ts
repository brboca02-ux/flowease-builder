/**
 * generate-post-image — Gera imagem para post Instagram usando Gemini 2.5 Flash Image (Nano Banana)
 * via API direta do Google (GEMINI_API_KEY) com fallback opcional para Lovable AI Gateway.
 * Salva no bucket post-media e atualiza instagram_posts.media_url.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY");
const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mime: string } {
  const m = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!m) throw new Error("Invalid data URL");
  const mime = m[1];
  const b64 = m[2];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, mime };
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/**
 * Gera imagem usando Gemini API direta (preferencial - usa GEMINI_API_KEY do Google Cloud)
 */
async function generateWithGeminiDirect(prompt: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!GEMINI_API_KEY) return null;

  const model = "gemini-2.5-flash-image";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ["IMAGE", "TEXT"],
      },
    }),
  });

  if (!res.ok) {
    const t = await res.text();
    console.error("Gemini direct error:", res.status, t);
    return null;
  }

  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  for (const p of parts) {
    if (p.inlineData?.data) {
      return {
        bytes: base64ToBytes(p.inlineData.data),
        mime: p.inlineData.mimeType ?? "image/png",
      };
    }
  }
  console.error("Gemini direct: no image in response", JSON.stringify(data).slice(0, 500));
  return null;
}

/**
 * Fallback: Lovable AI Gateway (pode dar 402 se sem créditos)
 */
async function generateWithLovableGateway(prompt: string): Promise<{ bytes: Uint8Array; mime: string } | null> {
  if (!LOVABLE_API_KEY) return null;

  const aiRes = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${LOVABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "google/gemini-2.5-flash-image",
      messages: [{ role: "user", content: prompt }],
      modalities: ["image", "text"],
    }),
  });

  if (!aiRes.ok) {
    const t = await aiRes.text();
    console.error("Lovable gateway error:", aiRes.status, t);
    return null;
  }

  const aiData = await aiRes.json();
  const imageUrl: string | undefined = aiData.choices?.[0]?.message?.images?.[0]?.image_url?.url;
  if (!imageUrl?.startsWith("data:")) return null;
  return dataUrlToBytes(imageUrl);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ ok: false, error: "unauthenticated" }, 401);

    const userClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData } = await userClient.auth.getUser();
    if (!userData.user) return json({ ok: false, error: "unauthenticated" }, 401);

    const { post_id, style_hint, objective, intensity, inject_human } = await req.json().catch(() => ({}));
    if (!post_id) return json({ ok: false, error: "post_id obrigatório" }, 400);

    const admin = createClient(SUPABASE_URL, SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Tenta encontrar em instagram_posts ou creative_drafts
    let postData: any = null;
    let tableName = "instagram_posts";
    let mediaColumn = "media_url";

    const { data: instagramPost } = await admin
      .from("instagram_posts")
      .select("id, user_id, title, caption, content_category, post_type")
      .eq("id", post_id)
      .eq("user_id", userData.user.id)
      .maybeSingle();

    if (instagramPost) {
      postData = instagramPost;
    } else {
      const { data: draft } = await admin
        .from("creative_drafts")
        .select("id, user_id, title, copy, format, category")
        .eq("id", post_id)
        .eq("user_id", userData.user.id)
        .maybeSingle();
      
      if (draft) {
        postData = {
          id: draft.id,
          user_id: draft.user_id,
          title: draft.title,
          caption: draft.copy,
          content_category: draft.category,
          post_type: (draft.format === "Instagram Feed" ? "feed" : draft.format === "Carrossel" ? "carousel" : draft.format?.toLowerCase()) || "feed"
        };
        tableName = "creative_drafts";
        mediaColumn = "thumbnail";
      }
    }

    if (!postData) return json({ ok: false, error: "post ou rascunho não encontrado" }, 404);

    const { data: cp } = await admin
      .from("user_content_profile")
      .select("niche, company_name, communication_tone, brand_palette, instagram_safe_palette, persona, visual_aesthetic, editorial_pillars, core_offer, target_audience, editorial_dna")
      .eq("user_id", userData.user.id)
      .maybeSingle();

    // Smart context fallback for incomplete profiles
    const niche = cp?.niche || "executive professional services";
    const brand = cp?.company_name || "Personal Brand";
    const tone = cp?.communication_tone || "highly authoritative, direct, and sophisticated";
    const persona = cp?.persona || "High-achieving entrepreneurs and decision-makers";
    
    // DNA Integration
    const dna = (cp?.editorial_dna as any) || {};
    const dnaKeywords = Array.isArray(dna.style_keywords) ? dna.style_keywords.join(", ") : "";
    const visualPrefs = dna.visual_preferences || {};
    const dnaMaterials = Array.isArray(visualPrefs.preferred_materials) ? visualPrefs.preferred_materials.join(", ") : "";
    const dnaLighting = visualPrefs.lighting_style || "";
    const dnaComposition = visualPrefs.composition_priority || "";

    // Adaptive aesthetic logic
    let aesthetic = cp?.visual_aesthetic || "Dark premium, cinematic lighting, high-contrast luxury";
    const isBright = aesthetic.toLowerCase().includes("clean") || 
                     aesthetic.toLowerCase().includes("bright") || 
                     aesthetic.toLowerCase().includes("white") ||
                     aesthetic.toLowerCase().includes("airy");

    if (!isBright && (aesthetic.toLowerCase().includes("professional") || aesthetic.toLowerCase().includes("corporate"))) {
      aesthetic = `${aesthetic}, but with high-end editorial contrast and dramatic shadows`;
    }

    const pillars: string[] = Array.isArray(cp?.editorial_pillars) ? cp!.editorial_pillars as string[] : [];
    const offer = cp?.core_offer ?? "";
    const palette = (cp?.instagram_safe_palette as { primary?: string; accent?: string } | null)
      ?? (cp?.brand_palette as { primary?: string; accent?: string } | null)
      ?? { primary: "#0a0a0a", accent: "#C9A84C" };

    const aspect = postData.post_type === "reels" || postData.post_type === "story"
      ? "9:16 (1080x1920 vertical)"
      : "4:5 (1080x1350 retrato Instagram feed)";

    const summary = (postData.caption || "").slice(0, 280);
    const category = postData.content_category ?? "educational";

    const headline = (postData.title ?? summary).replace(/["\n]/g, " ").slice(0, 120);
    
    // Objective-aware scene mapping (Recalibrated: Documentary & Authentic)
    const OBJECTIVE_SCENES: Record<string, string> = {
      authority: "Documentary editorial photography of a high-authority leader in a lived-in authentic private office. Naturalistic framing, cinematic grain, realistic light.",
      polemic: "Raw documentary frame of a broadcast environment. Dimly lit room, worn-in leather chair, vintage condenser microphone under a single harsh spotlight.",
      sales: "Authentic close-up of a high-stakes deal reality. Wooden table with slight scratches, quality fountain pen resting on a signed document, natural side lighting.",
      social_proof: "Candid editorial photo of verified proof. Worn notebook with handwritten growth charts, financial newspaper with annotations, authentic morning light.",
      lifestyle: "Documentary-style frame of an authentic high-end lifestyle corner. Private club vibe, lived-in leather, natural shadows, realistic material textures.",
      education: "Authentic study environment of a mentor. Heavy wooden desk, stacks of well-read books, classic pen on a real notebook. Naturalistic dramatic lighting.",
    };
    const objScene = objective && OBJECTIVE_SCENES[objective] ? OBJECTIVE_SCENES[objective] : "";
    
    let intensityNote = "";
    if (isBright) {
      intensityNote = intensity === 1 ? "soft high-key, minimal shadows" : intensity === 3 ? "crisp high-contrast white, vibrant highlights" : "balanced bright editorial lighting";
    } else {
      intensityNote = intensity === 1 ? "soft chiaroscuro, restrained contrast" : intensity === 3 ? "extreme contrast, deep noir blacks, dramatic spotlight" : "strong chiaroscuro, magazine-cover composition";
    }
    
    const humanTex = inject_human ? "Include one subtle human imperfection (a coffee ring, worn page corner, papers slightly off-axis, faint film grain). Avoid AI-perfect symmetry." : "";

    const basePrompt = style_hint || [
      `MASTERPIECE DOCUMENTARY EDITORIAL PHOTOGRAPHY for ${brand}. Aspect ratio ${aspect}.`,
      objScene ? `SCENE: ${objScene}.` : "",
      `LIGHTING: ${dnaLighting || "Naturalistic dramatic light, volumetric shadows, soft window light"}.`,
      humanTex,
      `CORE VIBE: ${aesthetic}. Mood: ${tone}.`,
      `SUBJECT: An authentic visual metaphor representing "${headline}" within the ${niche} niche.`,
      `VISUAL STYLE: Candid cinematic moment, 35mm film aesthetic, Kodak Portra 400 look, lived-in environment, high-end magazine quality.`,
      `TEXTURES: Raw realistic materials (${dnaMaterials || "worn wood, textured paper, cold steel, aged leather"}).`,
      `COMPOSITION: ${dnaComposition || "Natural framing, cinematic depth of field, realistic perspective."} Leave space for narrative impact.`,
      `COLOR SCHEME: Sophisticated ${palette.primary} tones with realistic atmospheric highlights.`,
      `TECHNICAL: 8k resolution, shot on Leica, authentic film grain, extremely sharp focus on details, professional documentary setup.`,
      `FORBIDDEN: NO 3D, NO generic stock photography, NO floating icons, NO clean corporate office, NO luxury clichés, NO artificial luxury renders, NO repetitive whiskey/marble.`,
      `STRICT: NO TEXT, NO LOGOS, NO WATERMARKS. JUST PURE AUTHENTIC VISUAL NARRATIVE.`,
    ].filter(Boolean).join(" ");

    const prompt = basePrompt;

    // 1) Tentar Gemini direto (GEMINI_API_KEY)
    let result = await generateWithGeminiDirect(prompt);
    let source = "gemini_direct";

    // 2) Fallback Lovable Gateway
    if (!result) {
      console.log("Gemini direct falhou, tentando Lovable Gateway...");
      result = await generateWithLovableGateway(prompt);
      source = "lovable_gateway";
    }

    if (!result) {
      return json({ ok: false, error: "image_generation_failed" }, 500);
    }

    const { bytes, mime } = result;
    const ext = mime.includes("png") ? "png" : mime.includes("jpeg") ? "jpg" : "png";
    const objectPath = `${userData.user.id}/${post_id}-${Date.now()}.${ext}`;

    const { error: upErr } = await admin.storage
      .from("post-media")
      .upload(objectPath, bytes, { contentType: mime, upsert: true });

    if (upErr) {
      console.error("Storage upload error:", upErr.message);
      return json({ ok: false, error: "storage_upload_failed" }, 500);
    }

    const storageRef = `post-media/${objectPath}`;

    const updatePayload: any = {
      [mediaColumn]: storageRef,
      updated_at: new Date().toISOString(),
    };
    if (tableName === "instagram_posts") {
      updatePayload.media_type = mime;
    }

    await admin
      .from(tableName)
      .update(updatePayload)
      .eq("id", post_id);

    await admin.from("post_events").insert({
      post_id,
      user_id: userData.user.id,
      event_type: "media_generated",
      payload: { source, path: storageRef, style_hint: style_hint ?? null },
    });

    const { data: signed } = await admin.storage
      .from("post-media")
      .createSignedUrl(objectPath, 60 * 60 * 24);

    return json({
      ok: true,
      media_url: storageRef,
      preview_url: signed?.signedUrl ?? null,
      mime,
      source,
    });
  } catch (e) {
    console.error("generate-post-image error:", e);
    return json({ ok: false, error: (e as Error).message }, 500);
  }
});
