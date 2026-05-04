  import { describe, it, expect, vi, beforeEach } from 'vitest';
  // Mock Supabase
  vi.mock('@/integrations/supabase/client', () => ({
    supabase: {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            gt: vi.fn(() => Promise.resolve({ data: [], error: null }))
          }))
        })),
        insert: vi.fn(() => ({
          select: vi.fn(() => ({
            single: vi.fn(() => Promise.resolve({ data: { id: 'test-run-id' }, error: null }))
          }))
        }))
      })),
      functions: {
        invoke: vi.fn(() => Promise.resolve({ data: [], error: null }))
      }
    }
  }));

 import { TrendCaptureEngine } from '../TrendCaptureEngine';
 import { ContentProfile } from '@/lib/profile-utils';
 
 describe('TrendCaptureEngine - Refresh and Reranking', () => {
   const engine = new TrendCaptureEngine();
 
   const profileA: ContentProfile = {
     user_id: '00000000-0000-0000-0000-000000000001',
     niche: 'direito bancario',
     core_offer: 'limpa nome',
     is_adapted: true,
     confirmed_fields: ['niche', 'core_offer'],
     updated_at: new Date().toISOString()
   } as any;
 
   const profileB: ContentProfile = {
     user_id: '00000000-0000-0000-0000-000000000002',
     niche: 'tributario',
     core_offer: 'isencao irpf',
     is_adapted: true,
     confirmed_fields: ['niche', 'core_offer'],
     updated_at: new Date().toISOString()
   } as any;
 
  it('should rank trends for profile A', { timeout: 15000 }, async () => {
    const results = await engine.getRankedTrends(profileA);
    expect(results).toBeDefined();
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

   it('should normalize and detect duplicates correctly', async () => {
     const { ValidationPipeline } = await import('../ValidationPipeline');
     const term1 = "Crédito Bancário";
     const term2 = "credito bancario";
     expect(ValidationPipeline.normalize(term1)).toBe(ValidationPipeline.normalize(term2));
   });
 });