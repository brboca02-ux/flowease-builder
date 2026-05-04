 import { describe, it, expect } from 'vitest';
 import { calculateCompleteness, CRITICAL_FIELDS } from '../profile-utils';
 
 describe('profile-utils - calculateCompleteness', () => {
   it('should return 0 completeness and many pending fields for empty profile', () => {
     const profile = {};
     const result = calculateCompleteness(profile);
     expect(result.completeness).toBe(0);
     expect(result.isAdapted).toBe(false);
     expect(result.pendingFields).toContain('company_name');
   });
 
   it('should handle confirmed fields correctly', () => {
     const profile = {
       company_name: 'Test Co',
       confirmed_fields: ['company_name']
     };
     const result = calculateCompleteness(profile);
     // 10 points for company_name (critical)
     expect(result.completeness).toBe(10);
     expect(result.unconfirmedFields).not.toContain('company_name');
   });
 
   it('should mark empty critical fields as unconfirmed/pending even if listed in confirmed_fields', () => {
     const profile = {
       company_name: '',
       confirmed_fields: ['company_name']
     };
     const result = calculateCompleteness(profile);
     expect(result.completeness).toBe(0);
     expect(result.unconfirmedFields).not.toContain('company_name'); // because it's in confirmed_fields, but it's empty
     expect(result.pendingFields).toContain('company_name');
   });
 
   it('should consider empty lists as not filled for critical fields', () => {
     const profile = {
       monitored_keywords: [],
       confirmed_fields: ['monitored_keywords']
     };
     const result = calculateCompleteness(profile);
     expect(result.completeness).toBe(0);
     expect(result.pendingFields).toContain('monitored_keywords');
   });
 
   it('should mark profile as adapted only when all critical fields are confirmed and filled', () => {
     const fullProfile = {
       company_name: 'Test',
       niche: 'Marketing',
       core_offer: 'SEO',
       primary_cta: 'Call',
       communication_tone: 'Formal',
       services_list: ['Service 1'],
       monitored_keywords: ['Keyword 1'],
       confirmed_fields: CRITICAL_FIELDS
     };
     const result = calculateCompleteness(fullProfile);
     expect(result.isAdapted).toBe(true);
     expect(result.completeness).toBeGreaterThanOrEqual(70);
   });
 });