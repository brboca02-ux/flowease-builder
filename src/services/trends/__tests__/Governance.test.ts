 import { describe, it, expect } from 'vitest';
 import { SemanticGovernance } from '../SemanticGovernance';
 
 describe('SemanticGovernance', () => {
   it('should calculate strong coverage for known niche', () => {
     const report = SemanticGovernance.calculateCoverage('direito bancario', 'defesa de bloqueio');
     expect(report.status).toBe('strong');
     expect(report.score).toBeGreaterThanOrEqual(60);
     expect(report.matchedThemes).toContain('judicial_defense');
   });
 
   it('should calculate missing coverage for unknown niche', () => {
     const report = SemanticGovernance.calculateCoverage('medicina nuclear', 'venda de aparelhos');
     expect(report.status).toBe('missing');
     expect(report.score).toBe(0);
   });
 
   it('should find explainable terms in text', () => {
     const terms = SemanticGovernance.getExplainability('Novo bloqueio judicial via SisbaJud detectado no Serasa');
     expect(terms).toContain('bloqueio judicial');
     expect(terms).toContain('sisbajud');
     expect(terms).toContain('serasa');
   });
 });