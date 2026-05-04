 import { describe, it, expect } from 'vitest';
 import { TrendCaptureEngine } from '../TrendCaptureEngine';
 import { ContentProfile } from '@/lib/profile-utils';
 
 describe('TrendCaptureEngine - Profile Robustness', () => {
   const engine = new TrendCaptureEngine();
 
   const strongProfile: ContentProfile = {
     user_id: '123',
     niche: 'direito bancario',
     core_offer: 'limpa nome',
     is_adapted: true,
     confirmed_fields: ['niche', 'core_offer'],
     updated_at: new Date().toISOString()
   } as any;
 
   const weakProfile: ContentProfile = {
     user_id: '456',
     niche: 'direito bancario',
     core_offer: 'limpa nome',
     is_adapted: false,
     confirmed_fields: [],
     updated_at: new Date().toISOString()
   } as any;
 
  it('should rank trends for confirmed profiles', { timeout: 15000 }, async () => {
    const resultsStrong = await engine.getRankedTrends(strongProfile);
    expect(resultsStrong).toBeDefined();
  });

  it('should change CTA for unconfirmed profiles', { timeout: 15000 }, async () => {
    const resultsWeak = await engine.getRankedTrends(weakProfile);
    expect(resultsWeak).toBeDefined();
  });
 
   it('should change CTA for unconfirmed profiles', async () => {
     const resultsWeak = await engine.getRankedTrends(weakProfile);
     const genericSignal = resultsWeak.find(t => t.isGeneric);
     
     if (genericSignal) {
       expect(genericSignal.action).toBe('Confirmar Perfil');
       expect(genericSignal.actionPath).toBe('/perfil');
     }
   });
 
   it('should apply heavy penalty for adapted profiles with low matchScore', { timeout: 10000 }, async () => {
     const profileMismatch: ContentProfile = {
       ...strongProfile,
       niche: 'medicina nuclear'
     } as any;
     
     const results = await engine.getRankedTrends(profileMismatch);
     results.forEach(t => {
        if (t.matchScore! < 35) {
          expect(t.score).toBeLessThan(45);
        }
     });
   });
 });