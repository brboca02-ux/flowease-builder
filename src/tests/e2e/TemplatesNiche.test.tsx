import { describe, it, expect } from 'vitest';
import { TEMPLATES } from '@/components/templates/templateDefinitions';

describe('E2E: Templates and Niche Alignment', () => {
  it('should not contain hardcoded credit niche references in general templates', () => {
    const templatesStr = JSON.stringify(TEMPLATES);
    
    expect(templatesStr).toBeDefined();
    
    const forbidden = ['serasa', 'spc', 'score de credito', 'limpa nome'];
    forbidden.forEach(term => {
      expect(templatesStr.toLowerCase()).not.toContain(term);
    });
  });

  it('should have templates compatible with Marketing niche', () => {
    const marketingKeywords = ['social', 'marketing', 'post', 'blog', 'seo'];
    const templatesStr = JSON.stringify(TEMPLATES).toLowerCase();
    
    const matches = marketingKeywords.filter(kw => templatesStr.includes(kw));
    expect(matches.length).toBeGreaterThan(0);
  });
});
