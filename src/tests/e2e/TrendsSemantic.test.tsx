import { describe, it, expect } from 'vitest';
import { ValidationPipeline } from '@/services/trends/ValidationPipeline';
import { buildGenerationContext } from '@/lib/generation-context';

describe('E2E: Trends and Semantic Governance', () => {
  const marketingProfile = {
    niche: 'Marketing e Presença Digital',
    core_offer: 'Presença digital e autoridade',
    monitored_keywords: ['branding', 'SEO', 'copywriting', 'estrategia', 'marketing digital', 'presença digital'],
    excluded_keywords: [],
    service_topics: ['Google Ads', 'Instagram', 'Branding', 'Marketing e Presença Digital'],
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
    // Use term that is BOTH in monitored_keywords AND niche AND service_topics
    const trend = { 
      termo: 'Branding e Estrategia', 
      origem: 'trends', 
      contexto: 'Novas tendencias em Marketing e Presença Digital' 
    };
    
    const result = ValidationPipeline.validate(trend as any, ctx);
    expect(result.isValid).toBe(true);
    // Score should be high enough for 'personalizado' (>= 75)
    expect(result.classification).toBe('personalizado');
  });

  it('should normalize terms and detect duplicates correctly', () => {
    const term1 = "Marketing Digital!";
    const term2 = "marketing digital";
    expect(ValidationPipeline.normalize(term1)).toBe(ValidationPipeline.normalize(term2));
  });
});
