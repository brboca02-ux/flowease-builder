export const HOOKS = {
  juridico: [
    "Você sabia que {pain} pode ser resolvido mais rápido do que parece?",
    "O erro que muita gente com {pain} comete sem perceber.",
    "Antes de aceitar qualquer acordo sobre {pain}, veja isso.",
    "3 direitos que você tem se estiver enfrentando {pain}.",
    "A verdade sobre {pain} que ninguém te conta.",
  ],
  financeiro: [
    "Como sair de {pain} sem comprometer todo o seu orçamento.",
    "O segredo para vencer {pain} e voltar a ter paz financeira.",
    "Pare de perder dinheiro com {pain} hoje mesmo.",
    "A estratégia definitiva para quem sofre com {pain}.",
    "Se você tem {pain}, este vídeo foi feito para você.",
  ],
  geral: [
    "O guia rápido para resolver {pain} de uma vez por todas.",
    "Por que {pain} ainda é um problema para você?",
    "A solução que você buscava para {pain} está aqui.",
    "Pare de sofrer com {pain} com este passo a passo.",
    "O que ninguém te diz sobre como superar {pain}.",
  ]
};

export const CTAS = {
  conversao: [
    "Clique no link da bio e agende uma consultoria agora.",
    "Chame no Direct para uma análise gratuita do seu caso.",
    "Toque no botão 'Saiba Mais' e garanta sua vaga.",
    "Responda 'QUERO' nos comentários que eu te envio o link.",
    "Acesse nosso site para ver a oferta completa.",
  ],
  engajamento: [
    "Gostou da dica? Salve para não esquecer!",
    "Marque alguém que precisa saber disso.",
    "Deixe sua dúvida nos comentários que eu respondo.",
    "Compartilhe nos seus stories e ajude mais pessoas.",
    "Qual sua opinião sobre isso? Comenta aqui embaixo.",
  ],
};

export const FORMULAS = {
  pas: {
    name: "PAS (Problema, Agitação, Solução)",
    structure: ["hook", "agitation", "solution", "cta"],
    build: (data: any) => {
      const hook = data.hook.replace("{pain}", data.pain).replace("{problema}", data.pain);
      const agitation = `Muita gente tenta resolver ${data.pain} do jeito errado e acaba piorando a situação, gerando ainda mais estresse e perda de tempo.`;
      const solution = `A boa notícia é que existe um método testado para ${data.offer} que resolve isso de forma definitiva e segura.`;
      return { hook, body: `${agitation}\n\n${solution}`, cta: data.cta };
    }
  },
  aida: {
    name: "AIDA (Atenção, Interesse, Desejo, Ação)",
    structure: ["hook", "interest", "desire", "cta"],
    build: (data: any) => {
      const hook = data.hook.replace("{pain}", data.pain).replace("{problema}", data.pain);
      const interest = `Você já percebeu como ${data.pain} afeta seu dia a dia e impede você de alcançar seus objetivos?`;
      const desire = `Com ${data.offer}, você retoma o controle e conquista a tranquilidade que merece, com resultados comprovados.`;
      return { hook, body: `${interest}\n\n${desire}`, cta: data.cta };
    }
  },
  myth_truth: {
    name: "Mito vs Verdade",
    structure: ["hook", "myth", "truth", "cta"],
    build: (data: any) => {
      const hook = `Mito ou Verdade: ${data.pain}?`;
      const myth = `Mito: Muitas pessoas acreditam que ${data.pain} não tem solução ou demora anos para resolver.`;
      const truth = `Verdade: Com a estratégia certa de ${data.offer}, é possível ter resultados em poucos dias.`;
      return { hook, body: `${myth}\n\n${truth}`, cta: data.cta };
    }
  }
};

export interface CreativeOptions {
  niche: string;
  pain: string;
  offer: string;
  tone: string;
  format: string;
  goal: string;
  formula?: keyof typeof FORMULAS;
}

export interface CreativeBlock {
  type: 'hook' | 'context' | 'promise' | 'proof' | 'offer' | 'cta';
  content: string;
  score: number;
  variationIndex: number;
}

export interface CreativeVariation {
  id: string;
  blocks: CreativeBlock[];
  totalScore: number;
  intensity: 'low' | 'medium' | 'high';
  style: 'direct' | 'storytelling' | 'educational';
  approach: 'aggressive' | 'emotional' | 'rational';
}

export const COPY_BLOCKS = {
  context: [
    "Muita gente acredita que {pain} é algo normal ou impossível de resolver.",
    "No cenário atual, enfrentar {pain} pode gerar uma cascata de outros problemas.",
    "O problema real com {pain} não é apenas o incômodo agora, mas o impacto no futuro.",
  ],
  promise: [
    "Mas com a abordagem correta de {offer}, tudo isso muda.",
    "Minha missão é mostrar como {offer} resolve isso de forma definitiva.",
    "Imagine nunca mais ter que se preocupar com {pain} graças ao {offer}.",
  ],
  proof: [
    "Mais de 500 pessoas já aplicaram esse método para resolver {pain}.",
    "Resultados comprovados mostram que {offer} é a rota mais rápida.",
    "Casos reais confirmam: quem usa {offer} deixa {pain} no passado.",
  ],
  offer_text: [
    "Hoje você tem a chance de acessar {offer} com condições exclusivas.",
    "A solução completa para {pain} está disponível agora através de {offer}.",
    "Não deixe {pain} travar sua vida. Use {offer} agora.",
  ]
};

const cache = new Map<string, CreativeVariation>();

export function generateCreativeBlocks(options: CreativeOptions & { 
  intensity?: 'low' | 'medium' | 'high';
  style?: 'direct' | 'storytelling' | 'educational';
  approach?: 'aggressive' | 'emotional' | 'rational';
}): CreativeVariation {
  const cacheKey = JSON.stringify(options);
  if (cache.has(cacheKey)) return cache.get(cacheKey)!;

  const { niche, pain, offer, goal, intensity = 'medium', style = 'direct', approach = 'emotional' } = options;

  const hookList = HOOKS[niche as keyof typeof HOOKS] || HOOKS.geral;
  const ctaList = CTAS[goal as keyof typeof CTAS] || CTAS.engajamento;

  const blocks: CreativeBlock[] = [
    { type: 'hook', content: applyModifiers(hookList[0].replace('{pain}', pain), { intensity, approach }), score: 85, variationIndex: 0 },
    { type: 'context', content: applyModifiers(COPY_BLOCKS.context[0].replace('{pain}', pain), { intensity, approach }), score: 80, variationIndex: 0 },
    { type: 'promise', content: applyModifiers(COPY_BLOCKS.promise[0].replace('{offer}', offer).replace('{pain}', pain), { intensity, approach }), score: 90, variationIndex: 0 },
    { type: 'proof', content: applyModifiers(COPY_BLOCKS.proof[0].replace('{offer}', offer).replace('{pain}', pain), { intensity, approach }), score: 75, variationIndex: 0 },
    { type: 'offer', content: applyModifiers(COPY_BLOCKS.offer_text[0].replace('{offer}', offer).replace('{pain}', pain), { intensity, approach }), score: 88, variationIndex: 0 },
    { type: 'cta', content: applyModifiers(ctaList[0], { intensity, approach }), score: 95, variationIndex: 0 },
  ];

  const variation: CreativeVariation = {
    id: Math.random().toString(36).substr(2, 9),
    blocks,
    totalScore: blocks.reduce((acc, b) => acc + b.score, 0) / blocks.length,
    intensity,
    style,
    approach
  };

  cache.set(cacheKey, variation);
  return variation;
}

export function regenerateBlock(
  type: CreativeBlock['type'], 
  options: CreativeOptions, 
  currentIndex: number,
  instruction?: string
): CreativeBlock {
  const { niche, pain, offer, goal } = options;
  let list: string[] = [];
  
  if (type === 'hook') list = HOOKS[niche as keyof typeof HOOKS] || HOOKS.geral;
  else if (type === 'cta') list = CTAS[goal as keyof typeof CTAS] || CTAS.engajamento;
  else if (type === 'context') list = COPY_BLOCKS.context;
  else if (type === 'promise') list = COPY_BLOCKS.promise;
  else if (type === 'proof') list = COPY_BLOCKS.proof;
  else if (type === 'offer') list = COPY_BLOCKS.offer_text;

  const nextIndex = (currentIndex + 1) % list.length;
  let content = list[nextIndex]
    .replace('{pain}', pain)
    .replace('{offer}', offer);

  if (instruction && instruction.trim().length > 3) {
    content = `${content}\n\n[Instrução aplicada: ${instruction}]`;
  }

  return {
    type,
    content,
    score: Math.floor(Math.random() * 20) + 75,
    variationIndex: nextIndex
  };
}

function applyModifiers(content: string, { intensity, approach }: any): string {
  let modified = content;
  if (intensity === 'high') modified = `🚨 ${modified.toUpperCase()}`;
  if (approach === 'aggressive') modified = `${modified} NÃO FIQUE PARA TRÁS!`;
  if (approach === 'emotional') modified = `💔 Sinta a diferença: ${modified}`;
  return modified;
}

export function generateCreativeDeterministic(options: CreativeOptions) {
  const nicheHooks = HOOKS[options.niche as keyof typeof HOOKS] || HOOKS.geral;
  const goalCtas = CTAS[options.goal as keyof typeof CTAS] || CTAS.engajamento;
  
  const formulaKey = options.formula || 'pas';
  const formula = FORMULAS[formulaKey];
  
  const hook = nicheHooks[0];
  const cta = goalCtas[0];
  
  const result = formula.build({
    hook,
    cta,
    pain: options.pain,
    offer: options.offer
  });
  
  return {
    ...result,
    formula: formula.name,
    visual_suggestion: `Cena mostrando uma pessoa lidando com ${options.pain} e depois encontrando alívio com ${options.offer}. Cores no tom ${options.tone}.`,
    hashtags: [`#${options.niche}`, `#${options.goal}`, `#marketingdigital`, `#copywriting`],
    quality_score: 85
  };
}

export function getHeuristicPerformance(variation: CreativeVariation) {
  return {
    estimatedCTR: (variation.totalScore / 100) * 2.5,
    conversionPotential: variation.approach === 'aggressive' ? 'Alta' : 'Moderada',
    readability: 'Alta',
    impact: variation.intensity === 'high' ? 'Forte' : 'Padrão'
  };
}

export function expandKeywords(keyword: string): string[] {
  const dictionary: Record<string, string[]> = {
    'limpeza de nome': ['nome negativado', 'score baixo', 'CPF restrito', 'Serasa', 'SPC', 'renegociação', 'acordo de dívida', 'recuperação financeira'],
    'marketing': ['presença digital', 'tráfego pago', 'site profissional', 'conversão', 'leads', 'SEO local', 'funil de vendas', 'google meu negócio', 'identidade visual'],
    'emagrecimento': ['perda de peso', 'dieta', 'queima de gordura', 'saúde', 'bem-estar', 'exercícios', 'metabolismo', 'reeducação alimentar'],
    'marketing digital': ['tráfego pago', 'vendas online', 'copywriting', 'estratégia', 'lançamento', 'infoproduto', 'funil de vendas', 'conversão'],
  };

  const normalized = keyword.toLowerCase();
  for (const [key, variations] of Object.entries(dictionary)) {
    if (normalized.includes(key)) return variations;
  }
  return [];
}
