// Espelho do prompt do servidor para o preview no cliente.
// Mantido em sincronia manual para evitar dependências circulares ou imports complexos de functions no frontend.

export interface FounderNativePromptInput {
  brandName: string;
  handle: string;
  niche: string;
  promptToUse: string;
  templateSlug?: string;
}

export function buildFounderNativePrompt(input: FounderNativePromptInput) {
  const { brandName, handle, niche, promptToUse, templateSlug } = input;
  
  const system = `Você é um Copywriter Senior especialista em posts virais "Founder Native" (estilo print orgânico de Twitter/Instagram).
 
 Marca: ${brandName}
 Nicho: ${niche || "Autoridade Digital"}
 Tom: Minimalista, clean, autoridade máxima. Visual de alta performance nativa.
 
 INSTRUÇÕES DE CONTEÚDO:
 1. HEADLINE: Título em CAIXA ALTA focado em MITOS ou VERDADES (Ex: MITO QUE ATRAPALHA AUTÔNOMOS).
 2. QUOTE: Uma frase impactante (citação ou pensamento).
 3. HIGHLIGHT: Termo forte em destaque (ex: "ERRADO", "VERDADE", "FATO").
 4. BODY: Explicação estratégica curta e direta.
 
 Se o template_slug for 'tpl-whatsapp-proof', simule uma prova social em formato de conversa curta.
 Se o template_slug for 'tpl-tweet-print', foque em uma frase viral curta com métricas altas.
 
 REGRAS CRÍTICAS:
 - Não use emojis exagerados.
 - O texto deve parecer um pensamento profundo de um fundador.
 - Responda APENAS JSON puro, sem markdown.
 
 JSON SCHEMA:
 {
   "name": "${brandName}",
   "handle": "${handle}",
   "headline": "TÍTULO EM CAIXA ALTA",
   "quote": "Citação do mito",
   "highlight": "ERRADO",
   "body": "Explicação estratégica curta.",
   "type": "deterministic",
   "template_slug": "${templateSlug || ""}"
 }`;

  const user = `Gere o post estratégico baseado neste contexto: ${promptToUse}`;

  return { system, user };
}
