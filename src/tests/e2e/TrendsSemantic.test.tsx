import { describe, it, expect } from 'vitest';
import { ValidationPipeline } from '@/services/trends/ValidationPipeline';
import { buildGenerationContext } from '@/lib/generation-context';

describe('E2E: Trends and Semantic Governance', () => {
  const marketingProfile = {
    niche: 'Marketing e Presença Digital',
    core_offer: 'Presença digital e autoridade',
    monitored_keywords: ['branding', 'SEO', 'copywriting', 'estrategia', 'marketing digital', 'presença digital'],
    excluded_keywords: [],
    service_topics: ['Google Ads', 'Instagram', 'Branding'],
    is_adapted: true
  };

  it('should block credit-related terms in marketing profile', () => {
    const ctx = buildGenerationContext(marketingProfile);
    const trend = { termo: 'Limpa nome Serasa', origem: 'google_trends', contexto: 'Como limpar nome' };
    
    const result = ValidationPipeline.validate(trend as any, ctx);
    expect(result.isValid).toBe(false);
    expect(result.classification).toBe('bloqueado');
  });

  it('should rank marketing terms highly for marketing profile', () => {
    const ctx = buildGenerationContext(marketingProfile);
    // Explicitly using niche and monitored keyword 'estrategia' to force high score
    const trend = { termo: 'Estrategia de Branding', origem: 'google_trends', contexto: 'Marketing e Presença Digital para 2024' };
    
    const result = ValidationPipeline.validate(trend as any, ctx);
    expect(result.isValid).toBe(true);
    // With matching: niche (+50), estrategia (monitored, +45), termsDetected: estrategia, niche
    // semanticScore = 2 * 35 (terms) + 1 * 45 (monitored) + 50 (niche) = 165 -> capped at 100
    // finalScore = (100 * 0.6) + (matched profile values * 0.4) + confidence
    // classification: personalizado if >= 75
    expect(result.classification).toBe('personalizado');
  });

  it('should normalize terms and detect duplicates correctly', () => {
    const term1 = "Marketing Digital!";
    const term2 = "marketing digital";
    expect(ValidationPipeline.normalize(term1)).toBe(ValidationPipeline.normalize(term2));
  });
});
