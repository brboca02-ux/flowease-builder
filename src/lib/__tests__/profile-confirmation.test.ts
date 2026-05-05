 import { describe, it, expect, vi } from 'vitest';
 import { calculateCompleteness, isUserFullyValidated } from '../profile-utils';
 
 describe('Profile Confirmation Logic', () => {
   const mockProfile: any = {
     user_id: 'user123',
     company_name: 'Test Co',
     niche: 'SaaS',
     core_offer: 'Productivity',
     primary_cta: 'Sign Up',
     communication_tone: 'Professional',
     services_list: ['Consulting'],
     monitored_keywords: ['AI'],
     confirmed_fields: [],
     profile_status: 'pending_review'
   };
 
  it('should not be adapted if critical fields are not confirmed', () => {
    const result = calculateCompleteness(mockProfile);
    expect(result.isAdapted).toBe(false);
    // Now in mockProfile only critical fields are filled, but none confirmed.
    // completeness only counts confirmed for critical.
    expect(result.completeness).toBe(0); 
  });

  it('should be ready for personalization and validated when all critical are confirmed', () => {
    const fullProfile = {
      ...mockProfile,
      confirmed_fields: ['company_name', 'niche', 'core_offer', 'primary_cta', 'communication_tone', 'services_list', 'monitored_keywords'],
      target_audience: 'Engineers',
      brand_palette: { primary: '#000' },
      short_description: 'Desc',
      site_url: 'https://site.com',
      signature_phrases: ['test'],
      market_focus: 'National'
    };
    const result = calculateCompleteness(fullProfile);
    expect(result.isAdapted).toBe(true);
    // 7 critical (70pts) + 5 secondary (target_audience, brand_palette, short_description, site_url, market_focus) (25pts) = 95
    // Adding signature_phrases (5pts) = 100
    expect(result.completeness).toBe(100); 
    expect(isUserFullyValidated(fullProfile)).toBe(true);
  });
 
   it('should detect real pendencies when critical fields are empty', () => {
     const profileWithEmpty = { ...mockProfile, company_name: '' };
     const result = calculateCompleteness(profileWithEmpty);
     expect(result.pendingFields).toContain('company_name');
   });
 
  it('should handle "Other" field in niche as unconfirmed if filled but not confirmed', () => {
    const profileOther = { ...mockProfile, niche: 'Outro', niche_custom: 'My Niche' };
    const result = calculateCompleteness(profileOther);
    // It should be in pending because it is not confirmed
    expect(result.pendingFields).toContain('niche');
    // But it should be in unconfirmed because it IS filled
     expect(result.unconfirmedFields).toContain('niche');
   });

   it('should block validation if critical list fields are empty', () => {
     const profileWithEmptyList = { ...mockProfile, services_list: [], confirmed_fields: ['services_list'] };
     const result = calculateCompleteness(profileWithEmptyList);
     // isAdapted should be false because services_list is empty even if in confirmed_fields
     expect(result.isAdapted).toBe(false);
   });

   it('should handle communication_tone as the only official tone field', () => {
     const profile = { 
       ...mockProfile, 
       communication_tone: 'Formal', 
       voice_tone: 'Obsolete',
       confirmed_fields: ['communication_tone']
     };
     const result = calculateCompleteness(profile);
     // communication_tone should not be pending if confirmed and filled
     expect(result.pendingFields).not.toContain('communication_tone');
   });
 });