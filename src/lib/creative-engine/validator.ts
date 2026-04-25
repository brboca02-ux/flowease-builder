export function calculateBlockScore(content: string, type: string) {
  let score = 70;
  
  const metrics = {
    clarity: content.length > 20 && content.length < 150 ? 20 : 10,
    specificity: content.includes('%') || content.includes('R$') || /\d+/.test(content) ? 20 : 5,
    emotional: /[!🔥💔🚨✨🎯🚀]/.test(content) ? 20 : 10,
    urgency: /\b(agora|hoje|última|vagas|tempo limitado)\b/i.test(content) ? 20 : 5,
    differentiation: content.length > 50 ? 20 : 10
  };

  const total = metrics.clarity + metrics.specificity + metrics.emotional + metrics.urgency + metrics.differentiation;
  
  return {
    total: Math.min(100, total),
    breakdown: metrics
  };
}

export function detectGenericText(content: string): string[] {
  const genericTerms = [
    'melhor solução',
    'qualidade garantida',
    'preço baixo',
    'venha conferir',
    'não perca essa oportunidade',
    'o melhor do mercado'
  ];

  return genericTerms.filter(term => content.toLowerCase().includes(term));
}
