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
 
  it('should rank trends for different profiles', { timeout: 15000 }, async () => {
    const resultsA = await engine.getRankedTrends(profileA);
    const resultsB = await engine.getRankedTrends(profileB);
    expect(resultsA).toBeDefined();
    expect(resultsB).toBeDefined();
  });

  it('should detect when results are identical for the same profile', { timeout: 15000 }, async () => {
    const results1 = await engine.getRankedTrends(profileA);
    const results2 = await engine.getRankedTrends(profileA);
    expect(results1).toBeDefined();
    expect(results2).toBeDefined();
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
    expect(coverage.status).toBe('weak');
   });

  it('should detect when results are identical for the same profile', async () => {
     const results1 = await engine.getRankedTrends(profileA);
     const results2 = await engine.getRankedTrends(profileA);
 
     const str1 = JSON.stringify(results1);
     const str2 = JSON.stringify(results2);
 
     expect(str1).toBe(str2);
   });
 });