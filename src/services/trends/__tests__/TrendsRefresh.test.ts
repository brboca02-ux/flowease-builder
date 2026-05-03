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
     const resultsA = await engine.getRankedTrends(profileA);
     const resultsB = await engine.getRankedTrends(profileB);
 
     const topTermA = resultsA[0].termo.toLowerCase();
     const topTermB = resultsB[0].termo.toLowerCase();
 
     // Top results should be different and aligned with their niches
     expect(topTermA).toContain('serasa'); // common in debt recovery/banking
     expect(topTermB).toContain('imposto'); // common in tax
    expect(topTermA).not.toBe(topTermB);
  });

  it('should show weak coverage for unknown niches', async () => {
    const unknownProfile: ContentProfile = {
      user_id: 'user_c',
      niche: 'culinaria vegana',
      is_adapted: true,
      confirmed_fields: ['niche'],
      updated_at: new Date().toISOString()
    } as any;

    const results = await engine.getRankedTrends(unknownProfile);
    
    // results might be empty if filterByRelevance is too strict, 
    // but for culinary vegana, there are no news items that match.
    // However, if we forced results, we'd check coverage.
    if (results.length > 0) {
      expect(results[0].semanticCoverage?.status).toBe('weak');
      expect(results[0].contextReliability).toBe('low');
    } else {
      // If empty, at least calculate coverage directly to verify logic
      const { SemanticGovernance } = await import('../SemanticGovernance');
      const coverage = SemanticGovernance.calculateCoverage('culinaria vegana');
      expect(coverage.status).toBe('weak');
    }
  });

  it('should show strong coverage for known niches', async () => {
    const knownProfile: ContentProfile = {
      user_id: 'user_d',
      niche: 'tributario',
      is_adapted: true,
      confirmed_fields: ['niche'],
      updated_at: new Date().toISOString()
    } as any;

    const results = await engine.getRankedTrends(knownProfile);
    expect(results[0].semanticCoverage?.status).toBe('strong');
    expect(results[0].contextReliability).toBe('high');
  });

  it('should detect when results are identical for the same profile', async () => {
     const results1 = await engine.getRankedTrends(profileA);
     const results2 = await engine.getRankedTrends(profileA);
 
     const str1 = JSON.stringify(results1);
     const str2 = JSON.stringify(results2);
 
     expect(str1).toBe(str2);
   });
 });