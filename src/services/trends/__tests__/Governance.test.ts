 import { describe, it, expect } from 'vitest';
 import { SemanticGovernance } from '../SemanticGovernance';
 import { buildGenerationContext } from '@/lib/generation-context';
 
 describe('SemanticGovernance', () => {
   it('should calculate strong coverage for confirmed profile', () => {
     const ctx = buildGenerationContext({ niche: 'marketing', is_adapted: true });
     const report = SemanticGovernance.calculateCoverage(ctx);
     expect(report.status).toBe('strong');
     expect(report.score).toBeGreaterThanOrEqual(60);
     expect(report.matchedThemes).toContain('judicial_defense');
   });
 
   it('should calculate missing coverage for incomplete profile', () => {
     const ctx = buildGenerationContext({ niche: '', is_adapted: false });
     const report = SemanticGovernance.calculateCoverage(ctx);
     expect(report.status).toBe('missing');
     expect(report.score).toBe(0);
   });
 
   it('should find explainable terms in text based on context', () => {
     const ctx = buildGenerationContext({ keywords: ['bloqueio', 'serasa'], is_adapted: true });
     const terms = SemanticGovernance.getExplainability('Novo bloqueio judicial via SisbaJud detectado no Serasa', ctx);
     expect(terms).toContain('bloqueio judicial');
     expect(terms).toContain('sisbajud');
     expect(terms).toContain('serasa');
   });
 });