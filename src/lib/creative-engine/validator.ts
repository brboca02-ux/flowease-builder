import { HOOKS, CTAS, FORMULAS } from './engine';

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
  let score = 50; // Base
  
  if (creative.hook.includes("?")) score += 10;
  if (creative.cta.toLowerCase().includes("clique") || creative.cta.toLowerCase().includes("bio")) score += 10;
  if (creative.hashtags && creative.hashtags.length >= 3) score += 10;
  if (creative.body.length > 50 && creative.body.length < 500) score += 20;
  
  return Math.min(100, score);
}
