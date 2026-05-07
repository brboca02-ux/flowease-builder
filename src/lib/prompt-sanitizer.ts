// Sanitização e validação de prompts do Acelera IA.
// Roda no client (validação visual antes do envio) e no server (defesa em profundidade).

import { buildFounderNativePrompt } from "./founder-native-prompt";

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+|the\s+)?previous\s+(?:instructions|prompts?)/gi,
  /disregard\s+(?:all\s+|the\s+)?(?:previous|above)/gi,
  /^\s*system\s*:\s*/gim,
  /<\|im_start\|>/gi,
  /<\|im_end\|>/gi,
  /\[\s*INST\s*\]/gi,
];

export function sanitizePrompt(input: string, max = 4000): string {
  let s = String(input ?? "");
  // Remove control chars exceto \n, \t
  s = s.replace(/[\x00-\x08\x0B-\x1F\x7F]/g, "");
  s = s.replace(/\r\n?/g, "\n");
  s = s.replace(/[ \t]+/g, " ");
  s = s.replace(/\n{3,}/g, "\n\n");
  for (const re of INJECTION_PATTERNS) s = s.replace(re, "");
  return s.trim().slice(0, max);
}

export interface AceleraSetup {
  referenceImageUrl: string;
  basePrompt: string;
  productInfo: string;
  variations: string[];
  count: number;
  pain?: string;
  offer?: string;
  editorial_pillars?: string[];
   visual_aesthetic?: string;
   persona?: string;
   visualMode?: string;
}

export function validateInputs(setup: AceleraSetup): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

   // Imagem não é estritamente necessária no início se houver site_url (fallback via automação)
   // Mas para o motor atual, ainda é necessária se não estiver em modo site_import
  const product = sanitizePrompt(setup.productInfo, 800);
  // Agora facultativo se pain/offer preenchidos para acelerar o fluxo
  if (product.length < 20 && (!setup.pain || setup.pain.length < 5)) {
    errors.push("Descreva seu produto ou defina uma Dor/Problema estratégica.");
  }
  const base = sanitizePrompt(setup.basePrompt, 2000);
  if (base.length < 10) {
    errors.push("Prompt-base vazio ou muito curto. Use o botão 'Regerar prompt'.");
  }
  const isSimpleMode = setup.visualMode === "founder_native" || setup.visualMode === "tweet_style";
  if (!isSimpleMode && (!Number.isFinite(setup.count) || setup.count < 6 || setup.count > 48)) {
    errors.push("Quantidade deve estar entre 6 e 48 criativos.");
  }
  const variations = (setup.variations || []).map((v) => sanitizePrompt(v, 200)).filter(Boolean);
  if (variations.length === 0) {
    warnings.push("Sem variações ativas — todos os criativos ficarão visualmente iguais.");
  }
  if (base.length + product.length > 3500) {
    warnings.push("Prompt final muito grande — pode ser truncado.");
  }

  return { ok: errors.length === 0, errors, warnings };
}

 export function buildFinalPromptPreview(setup: AceleraSetup): string {
   const visualMode = setup.visualMode || "default";
   const isSocialNative = visualMode.includes('founder_native') || 
                          visualMode.includes('tweet') || 
                          visualMode.includes('whatsapp') ||
                          visualMode.includes('linkedin');
 
   if (isSocialNative) {
     const product = sanitizePrompt(setup.productInfo, 800);
     const pain = setup.pain ? sanitizePrompt(setup.pain, 200) : "";
     const promptToUse = [product, pain].filter(Boolean).join(" | ");
     
     const { system, user } = buildFounderNativePrompt({
       brandName: "Infinda Digital",
       handle: "@infindadigital",
       niche: "Autoridade Digital",
       promptToUse: promptToUse || "Mito que atrapalha profissionais autônomos",
       templateSlug: visualMode
     });
 
     return [
       "▶ ENGINE: SOCIAL NATIVE (REAL INTERFACE)",
       "• Estilo: Print orgânico, minimalista, autoridade real.",
       "• Nota: Sem luxo excessivo ou iluminação artificial.",
       "",
       `[SYSTEM PROMPT]`,
       system,
       "",
       `[USER PROMPT]`,
       user,
       "",
       "(Nota: No modo Social Native, a IA gera o conteúdo textual e o sistema renderiza o visual determinístico real)"
     ].join("\n");
   }
 
   // Modo Editorial/Documentário/Ad (Fotográfico)
   const base = sanitizePrompt(setup.basePrompt, 2000);
   const product = sanitizePrompt(setup.productInfo, 800);
   const aesthetic = setup.visual_aesthetic ? sanitizePrompt(setup.visual_aesthetic, 300) : "Chiaroscuro, premium, alto impacto.";
   const variations = (setup.variations || []).map((v) => sanitizePrompt(v, 200)).filter(Boolean);
 
   return [
       "▶ ENGINE: EDITORIAL (HIGH PERFORMANCE AD)",
       "▶ POSICIONAMENTO ESTRATÉGICO:",
       setup.pain ? `• Dor/Problema: ${setup.pain}` : null,
       `• Estética: ${aesthetic}`,
       "",
       "▶ VISUAL IMPACT RULES (CRITICAL):",
       "• Use cinematic lighting with deep shadows and high contrast.",
       "• Sharp focus, 8k editorial photograph quality.",
       "• Avoid flat corporate looks.",
       "",
       "▶ INSTRUÇÕES BASE:",
       base || product || "—",
       "",
       `▶ VARIAÇÕES (${variations.length}):`,
       variations.length ? variations.map((v, i) => `${i + 1}. ${v}`).join("\n") : "— (nenhuma)",
     ].filter(line => line !== null).join("\n");
 }
