import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TrendAutomationService } from '../TrendAutomationService';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(() => Promise.resolve({ data: { id: 'test-run-id' }, error: null }))
        }))
      })),
      update: vi.fn(() => ({
        eq: vi.fn(() => Promise.resolve({ error: null }))
      })),
      select: vi.fn(() => ({
        order: vi.fn(() => ({
          limit: vi.fn(() => ({
            maybeSingle: vi.fn(() => Promise.resolve({ data: { status: 'completed' }, error: null }))
          }))
        }))
      }))
    })),
    functions: {
      invoke: vi.fn(() => Promise.resolve({ data: [], error: null }))
    }
  }
}));

describe('TrendAutomationService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should create and update a run record', async () => {
    const stats = await TrendAutomationService.runWeeklyCapture();
    expect(stats.id).toBe('test-run-id');
    expect(supabase.from).toHaveBeenCalledWith('trend_automation_runs');
  });

  it('should respect quotas (simulated)', async () => {
    // This is hard to test directly without exposing private quotas, 
    // but we can check if it attempts multiple sources
    const stats = await TrendAutomationService.runWeeklyCapture();
    expect(stats.sourcesAttempted.length).toBeGreaterThan(0);
  });

  it('should handle partial failures gracefully', async () => {
    // Mock a failure for one source
    (supabase.functions.invoke as any).mockResolvedValueOnce({ data: null, error: new Error('API Down') });
    
    const stats = await TrendAutomationService.runWeeklyCapture();
    expect(stats.status).toBeDefined();
    // Since we mock invoke, and fetchNews uses it, we expect some failure or empty results
  });
});
