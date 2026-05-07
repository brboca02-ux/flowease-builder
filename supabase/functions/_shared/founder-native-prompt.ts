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
 Tom: Minimalista, clean, autoridade máxima.
 
 INSTRUÇÕES DE CONTEÚDO:
 1. HEADLINE: Título em CAIXA ALTA focado em MITOS ou VERDADES (Ex: MITO QUE ATRAPALHA AUTÔNOMOS).
 2. QUOTE: Uma frase entre aspas que represente um senso comum equivocado.
 3. HIGHLIGHT: Use sempre "ERRADO".
 4. BODY: Um parágrafo curto (máx 3 linhas) explicando a verdade ou a solução da ${brandName}.
 
  REGRAS CRÍTICAS:
  - Não use emojis exagerados.
  - O texto deve parecer um pensamento profundo de um fundador.
  - Responda APENAS JSON puro, sem markdown.
  - Gere EXATAMENTE UMA única variante de conteúdo. Não gere listas ou múltiplos objetos.
 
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
