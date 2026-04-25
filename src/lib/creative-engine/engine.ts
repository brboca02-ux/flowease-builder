import { HOOKS, CTAS, FORMULAS, CreativeOptions } from './engine';
import { validateCreativeQuality } from './validator';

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

export const COPY_FORMULAS = {
  hook: {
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
  },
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
  offer: [
    "Hoje você tem a chance de acessar {offer} com condições exclusivas.",
    "A solução completa para {pain} está disponível agora através de {offer}.",
    "Não deixe {pain} travar sua vida. Use {offer} agora.",
  ],
  cta: {
    conversao: [
      "Clique no link da bio e agende uma consultoria agora.",
      "Chame no Direct para uma análise gratuita do seu caso.",
      "Toque no botão 'Saiba Mais' e garanta sua vaga.",
    ],
    engajamento: [
      "Gostou da dica? Salve para não esquecer!",
      "Marque alguém que precisa saber disso.",
      "Qual sua opinião sobre isso? Comenta aqui embaixo.",
    ],
  }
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

  const hookList = COPY_FORMULAS.hook[niche as keyof typeof COPY_FORMULAS.hook] || COPY_FORMULAS.hook.geral;
  const ctaList = COPY_FORMULAS.cta[goal as keyof typeof COPY_FORMULAS.cta] || COPY_FORMULAS.cta.engajamento;

  const blocks: CreativeBlock[] = [
    { type: 'hook', content: applyModifiers(hookList[0].replace('{pain}', pain), { intensity, approach }), score: 85, variationIndex: 0 },
    { type: 'context', content: applyModifiers(COPY_FORMULAS.context[0].replace('{pain}', pain), { intensity, approach }), score: 80, variationIndex: 0 },
    { type: 'promise', content: applyModifiers(COPY_FORMULAS.promise[0].replace('{offer}', offer).replace('{pain}', pain), { intensity, approach }), score: 90, variationIndex: 0 },
    { type: 'proof', content: applyModifiers(COPY_FORMULAS.proof[0].replace('{offer}', offer).replace('{pain}', pain), { intensity, approach }), score: 75, variationIndex: 0 },
    { type: 'offer', content: applyModifiers(COPY_FORMULAS.offer[0].replace('{offer}', offer).replace('{pain}', pain), { intensity, approach }), score: 88, variationIndex: 0 },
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
  currentIndex: number
): CreativeBlock {
  const { niche, pain, offer, goal } = options;
  let list: string[] = [];
  
  if (type === 'hook') list = COPY_FORMULAS.hook[niche as keyof typeof COPY_FORMULAS.hook] || COPY_FORMULAS.hook.geral;
  else if (type === 'cta') list = COPY_FORMULAS.cta[goal as keyof typeof COPY_FORMULAS.cta] || COPY_FORMULAS.cta.engajamento;
  else list = COPY_FORMULAS[type as keyof typeof COPY_FORMULAS] as string[];

  const nextIndex = (currentIndex + 1) % list.length;
  const content = list[nextIndex]
    .replace('{pain}', pain)
    .replace('{offer}', offer);

  return {
    type,
    content,
    score: Math.floor(Math.random() * 20) + 75, // Simplified scoring for now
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
    'emagrecimento': ['perda de peso', 'dieta', 'queima de gordura', 'saúde', 'bem-estar', 'exercícios', 'metabolismo', 'reeducação alimentar'],
    'marketing digital': ['tráfego pago', 'vendas online', 'copywriting', 'estratégia', 'lançamento', 'infoproduto', 'funil de vendas', 'conversão'],
  };

  const normalized = keyword.toLowerCase();
  for (const [key, variations] of Object.entries(dictionary)) {
    if (normalized.includes(key)) return variations;
  }
  return [];
}
