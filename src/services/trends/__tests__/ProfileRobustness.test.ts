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
 
   it('should give higher matchScore for confirmed profiles', async () => {
     const resultsStrong = await engine.getRankedTrends(strongProfile);
     const resultsWeak = await engine.getRankedTrends(weakProfile);
     
     const term = 'Serasa limpa nome vale a pena';
     const strongMatch = resultsStrong.find(t => t.termo === term);
     const weakMatch = resultsWeak.find(t => t.termo === term);
     
     expect(strongMatch!.matchScore).toBeGreaterThan(weakMatch!.matchScore!);
   });
 
   it('should change CTA for unconfirmed profiles', async () => {
     const resultsWeak = await engine.getRankedTrends(weakProfile);
     const genericSignal = resultsWeak.find(t => t.isGeneric);
     
     if (genericSignal) {
       expect(genericSignal.action).toBe('Confirmar Perfil');
       expect(genericSignal.actionPath).toBe('/perfil');
     }
   });
 
   it('should apply heavy penalty for adapted profiles with low matchScore', async () => {
     const profileMismatch: ContentProfile = {
       ...strongProfile,
       niche: 'medicina nuclear' // No keywords for this in dictionary yet
     } as any;
     
     const results = await engine.getRankedTrends(profileMismatch);
     // Signals that don't match the adapted profile should have very low scores
     results.forEach(t => {
        if (t.matchScore! < 35) {
          expect(t.score).toBeLessThan(40);
        }
     });
   });
 });