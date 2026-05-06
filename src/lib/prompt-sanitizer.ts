// Sanitização e validação de prompts do Acelera IA.
// Roda no client (validação visual antes do envio) e no server (defesa em profundidade).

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
  if (!Number.isFinite(setup.count) || setup.count < 6 || setup.count > 48) {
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
  const base = sanitizePrompt(setup.basePrompt, 2000);
  const product = sanitizePrompt(setup.productInfo, 800);
  const variations = (setup.variations || [])
    .map((v) => sanitizePrompt(v, 200))
    .filter(Boolean);
  const pain = setup.pain ? sanitizePrompt(setup.pain, 200) : "";
  const offer = setup.offer ? sanitizePrompt(setup.offer, 200) : "";
  const aesthetic = setup.visual_aesthetic ? sanitizePrompt(setup.visual_aesthetic, 300) : "";
  const persona = setup.persona ? sanitizePrompt(setup.persona, 500) : "";
   const pillars = (setup.editorial_pillars || []).join(", ");
   const visualMode = setup.visualMode || "default";

    if (visualMode === 'founder_native' || visualMode === 'tweet_style') {
      return [
        "CRIAR IMAGEM EM FORMATO DE POST NATIVO DE REDE SOCIAL, ESTILO INSTAGRAM/TWITTER, COM APARÊNCIA DE PRINT REAL.",
        "",
        "FORMATO:",
        "* Fundo branco",
        "* Proporção 4:5",
        "* Layout minimalista",
        "* Margens internas amplas",
        "* Visual limpo, simples e orgânico",
        "",
        "CABEÇALHO:",
        "* Avatar circular no canto superior esquerdo",
        "* Nome: Infinda Digital",
        "* Selo azul de verificado ao lado do nome",
        "* Usuário: @infindadigital",
        "* Tempo: 2h",
        "",
        "TEXTO PRINCIPAL (IA GERA CONTEÚDO BASEADO NO CONTEXTO):",
        product ? `* Contexto: ${product}` : null,
        pain ? `* Foco na Dor: ${pain}` : null,
        offer ? `* Foco na Oferta: ${offer}` : null,
        "",
        "REGRAS DE CONTEÚDO (ESTRUTURA):",
        "1. Headline: Título impactante (ex: MITO QUE ATRAPALHA...)",
        "2. Quote: Frase curta entre aspas que represente o mito.",
        "3. Highlight: Palavra de impacto (ERRADO) em vermelho.",
        "4. Body: Parágrafo explicativo trazendo a visão da Infinda.",
        "",
        "RODAPÉ (ELEMENTOS FIXOS):",
        "* Barra cinza clara",
        "* Métricas discretas: 1.247 curtidas · 89 comentários · 42 compart.",
        "* Texto pequeno: Curtido por marcos.silva e outros",
        "",
        "NÃO USAR:",
        "* fundo abstrato, render 3D, iluminação cinematográfica",
        "* mármore, couro, metal ou luxo",
        "* ícones flutuantes, imagens de escritório",
        "* aparência de anúncio, efeitos visuais exagerados",
        "",
        "RESULTADO:",
        "A imagem deve parecer um print real de um post publicado em rede social, não uma arte feita por IA.",
        "",
        `[DETERMINISTIC RENDERER HASH]: PROMPT_ID_${Math.random().toString(36).substring(7).toUpperCase()}`
      ].filter(line => line !== null).join("\n");
    }

    return [
      "▶ POSICIONAMENTO ESTRATÉGICO:",
      pain ? `• Dor/Problema: ${pain}` : null,
      offer ? `• Oferta/Solução: ${offer}` : null,
      persona ? `• Persona: ${persona}` : "• Persona: Empreendedores de alto nível buscando autoridade.",
      aesthetic ? `• Estética: ${aesthetic}` : "• Estética: Chiaroscuro, premium, alto impacto.",
      pillars ? `• Pilares: ${pillars}` : null,
      "",
      "▶ CONTEXTO DO PRODUTO/OFERTA:",
      product || "—",
      "",
      "▶ VISUAL IMPACT RULES (CRITICAL):",
      "• Use cinematic lighting with deep shadows and high contrast.",
      "• Textures: marble, brushed metal, polished wood, leather.",
      "• Sharp focus, 8k editorial photograph quality.",
      "• Avoid flat corporate looks, avoid soft minimalist icons.",
      "",
      "▶ INSTRUÇÕES BASE DE GERAÇÃO:",
      base || "—",
      "",
      "▶ LAYOUT INVARIANTE (FIXO EM TODAS AS VARIAÇÕES):",
      "• Logo no canto superior esquerdo (~10% da largura)",
      "• Apresentador à direita (~45% da composição)",
      "• Headline centralizada, bold, máx. 2 linhas",
      "• CTA na base centralizado, com glow sutil",
      "",
      `▶ VARIAÇÕES APLICADAS (${variations.length}):`,
      variations.length ? variations.map((v, i) => `${i + 1}. ${v}`).join("\n") : "— (nenhuma)",
      "",
      "▶ REGRAS:",
      "• Variações afetam APENAS cores, expressões, iluminação e tom.",
      "• Layout, headline, CTA e logo NUNCA mudam de posição.",
      "• Resultado deve parecer da MESMA campanha (identidade visual).",
    ].filter(line => line !== null).join("\n");
}
