export function validateCreativeQuality(creative: any) {
  const errors = [];
  const tips = [];
  
  if (!creative.hook || creative.hook.length < 10) {
    errors.push("Gancho muito curto ou ausente.");
  }
  
  if (!creative.cta || creative.cta.length < 5) {
    errors.push("CTA (Call to Action) ausente ou fraco.");
  }
  
  if (creative.body && creative.body.length > 2000) {
    tips.push("O texto está muito longo, considere encurtar para melhor engajamento.");
  }

  const score = calculateScore(creative);
  
  return {
    isValid: errors.length === 0,
    score,
    errors,
    tips
  };
}

function calculateScore(creative: any) {
  let score = 50;
  
  if (creative.hook?.includes("?")) score += 10;
  if (creative.cta?.toLowerCase().includes("clique") || creative.cta?.toLowerCase().includes("bio")) score += 10;
  if (creative.hashtags && creative.hashtags.length >= 3) score += 10;
  if (creative.body?.length > 50 && creative.body?.length < 500) score += 20;
  
  return Math.min(100, score);
}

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
