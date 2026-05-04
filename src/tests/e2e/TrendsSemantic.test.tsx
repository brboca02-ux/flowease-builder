import { describe, it, expect } from 'vitest';
import { ValidationPipeline } from '@/services/trends/ValidationPipeline';
import { TrendCaptureEngine } from '@/services/trends/TrendCaptureEngine';
import { buildGenerationContext } from '@/lib/generation-context';

describe('E2E: Trends and Semantic Governance', () => {
  const marketingProfile = {
    niche: 'Marketing e Presença Digital',
    core_offer: 'Presença digital e autoridade',
    monitored_keywords: ['branding', 'SEO', 'copywriting'],
    excluded_keywords: [],
    service_topics: ['Google Ads', 'Instagram'],
    is_adapted: true
  };

  const incompleteProfile = {
    niche: '',
    core_offer: '',
    monitored_keywords: [],
    excluded_keywords: [],
    service_topics: [],
    is_adapted: false
  };

  it('should block credit-related terms in marketing profile', () => {
    const ctx = buildGenerationContext(marketingProfile);
    const trend = { termo: 'Limpa nome Serasa', origem: 'google_trends', contexto: 'Como limpar nome' };
    
    const result = ValidationPipeline.validate(trend as any, ctx);
    expect(result.isValid).toBe(false);
    expect(result.classification).toBe('bloqueado');
    expect(result.reasons[0]).toContain('proteção de nicho');
  });

  it('should rank marketing terms highly for marketing profile', () => {
    const ctx = buildGenerationContext(marketingProfile);
    const trend = { termo: 'Estrategia de Branding 2024', origem: 'google_trends', contexto: 'Tendencias de branding' };
    
    const result = ValidationPipeline.validate(trend as any, ctx);
    expect(result.isValid).toBe(true);
    expect(result.score).toBeGreaterThan(60);
    expect(result.classification).toBe('personalizado');
  });

  it('should handle incomplete profiles with fallback classification', () => {
    const ctx = buildGenerationContext(incompleteProfile);
    const trend = { termo: 'Noticia Geral', origem: 'google_trends', contexto: 'Algo acontecendo' };
    
    const result = ValidationPipeline.validate(trend as any, ctx);
    // Should be valid if score > threshold (25 for incomplete)
    // But since it has no relevance, it might be weak/bloqueado
    if (result.isValid) {
      expect(result.classification).toBe('mercado');
    } else {
      expect(result.classification).toBe('bloqueado');
    }
  });

  it('should normalize terms and detect duplicates correctly', () => {
    const term1 = "Marketing Digital!";
    const term2 = "marketing digital";
    expect(ValidationPipeline.normalize(term1)).toBe(ValidationPipeline.normalize(term2));
  });
});
