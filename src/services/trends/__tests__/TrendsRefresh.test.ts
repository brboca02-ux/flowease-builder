 import { describe, it, expect, vi } from 'vitest';
 import { TrendCaptureEngine } from '../TrendCaptureEngine';
 import { ContentProfile } from '@/lib/profile-utils';
 
 describe('TrendCaptureEngine - Refresh and Reranking', () => {
   const engine = new TrendCaptureEngine();
 
   const profileA: ContentProfile = {
     user_id: 'user_a',
     niche: 'direito bancario',
     core_offer: 'limpa nome',
     is_adapted: true,
     confirmed_fields: ['niche', 'core_offer'],
     updated_at: new Date().toISOString()
   } as any;
 
   const profileB: ContentProfile = {
     user_id: 'user_a',
     niche: 'tributario',
     core_offer: 'isencao irpf',
     is_adapted: true,
     confirmed_fields: ['niche', 'core_offer'],
     updated_at: new Date().toISOString()
   } as any;
 
  it('should rerank signals when profile changes from A to B', async () => {
    // We mock the fetchers to ensure predictable data in test environment
    vi.spyOn(engine, 'fetchNews').mockResolvedValue([
      { termo: 'Notícia de Tributário', origem: 'news', contexto: 'imposto de renda tributario' },
      { termo: 'Notícia de Bancário', origem: 'news', contexto: 'serasa e dividas direito bancario' }
    ]);

    const resultsA = await engine.getRankedTrends(profileA);
    const resultsB = await engine.getRankedTrends(profileB);

    const topTermsA = resultsA.map(r => r.termo.toLowerCase());
    const topTermsB = resultsB.map(r => r.termo.toLowerCase());

    // resultsA is 'direito bancario'
    expect(topTermsA[0]).toContain('bancário');
    
    // resultsB is 'tributario'
    expect(topTermsB[0]).toContain('tributário');
    
    expect(topTermsA[0]).not.toBe(topTermsB[0]);
  });

   it('should show missing coverage for incomplete profile', async () => {
     const { SemanticGovernance } = await import('../SemanticGovernance');
     const { buildGenerationContext } = await import('@/lib/generation-context');
     const ctx = buildGenerationContext({ niche: '', is_adapted: false });
     const coverage = SemanticGovernance.calculateCoverage(ctx);
     expect(coverage.status).toBe('missing');
   });
 
   it('should show strong coverage for adapted profile', async () => {
     const { SemanticGovernance } = await import('../SemanticGovernance');
     const { buildGenerationContext } = await import('@/lib/generation-context');
     const ctx = buildGenerationContext({ niche: 'marketing', is_adapted: true });
     const coverage = SemanticGovernance.calculateCoverage(ctx);
     expect(coverage.status).toBe('strong');
   });

  it('should detect when results are identical for the same profile', async () => {
     const results1 = await engine.getRankedTrends(profileA);
     const results2 = await engine.getRankedTrends(profileA);
 
     const str1 = JSON.stringify(results1);
     const str2 = JSON.stringify(results2);
 
     expect(str1).toBe(str2);
   });
 });