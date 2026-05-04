 import { describe, it, expect } from 'vitest';
 import { getProfileFingerprint } from '../lib/profile-utils';
 
 describe('Niche Standardization Logic', () => {
   it('should include niche_category and niche_custom in fingerprint', () => {
     const profile = {
       niche: 'Marketing',
       niche_category: 'Marketing',
       niche_custom: null,
       updated_at: '2024-01-01T00:00:00Z'
     };
     
     const fingerprint = getProfileFingerprint(profile as any);
     expect(fingerprint).toContain('Marketing');
     expect(fingerprint).toContain('v1-');
   });
 
   it('should differentiate fingerprints with same effective niche but different categories', () => {
     const profile1 = {
       niche: 'Consultoria Especializada',
       niche_category: 'Consultoria',
       niche_custom: null,
       updated_at: '2024-01-01T00:00:00Z'
     };
     
     const profile2 = {
       niche: 'Consultoria Especializada',
       niche_category: 'Outro',
       niche_custom: 'Consultoria Especializada',
       updated_at: '2024-01-01T00:00:00Z'
     };
     
     const f1 = getProfileFingerprint(profile1 as any);
     const f2 = getProfileFingerprint(profile2 as any);
     
     expect(f1).not.toBe(f2);
   });
 
   it('should maintain compatibility with old profiles (only niche field)', () => {
     const profile = {
       niche: 'Antigo Nicho',
       updated_at: '2024-01-01T00:00:00Z'
     };
     
     const fingerprint = getProfileFingerprint(profile as any);
     expect(fingerprint).toContain('Antigo Nicho');
   });
 });