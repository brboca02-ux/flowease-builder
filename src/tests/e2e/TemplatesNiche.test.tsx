import { describe, it, expect } from 'vitest';
import { templateDefinitions } from '@/components/templates/templateDefinitions';

describe('E2E: Templates and Niche Alignment', () => {
  it('should not contain hardcoded credit niche references in general templates', () => {
    const templatesStr = JSON.stringify(templateDefinitions);
    
    // Check for "old" niche artifacts
    const forbidden = ['serasa', 'spc', 'score de credito', 'limpa nome'];
    forbidden.forEach(term => {
      expect(templatesStr.toLowerCase()).not.toContain(term);
    });
  });

  it('should have templates compatible with Marketing niche', () => {
    const marketingKeywords = ['branding', 'autoridade', 'conteudo', 'vendas', 'digital'];
    const templatesStr = JSON.stringify(templateDefinitions).toLowerCase();
    
    const matches = marketingKeywords.filter(kw => templatesStr.includes(kw));
    // At least some templates should touch these concepts
    expect(matches.length).toBeGreaterThan(0);
  });
});
