import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TrendAutomationService } from '../TrendAutomationService';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    upsert: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: { id: 'test-run-id' }, error: null }),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    functions: {
      invoke: vi.fn().mockResolvedValue({ data: [], error: null })
    }
  }
}));

describe('TrendAutomationService Operational Validation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should track quota consumption and quality score', async () => {
    // Mock settings
    (supabase.from as any)().select.mockResolvedValueOnce({
      data: [{ key: 'global_capture_active', value: true }],
      error: null
    });

    // Mock quotas
    (supabase.from as any)().select.mockResolvedValueOnce({
      data: [
        { source: 'google_news', limit_count: 100, remaining_count: 50, reset_at: new Date().toISOString() }
      ],
      error: null
    });

    // Simulate run
    const stats = await TrendAutomationService.runWeeklyCapture({ niche: 'Marketing' } as any);

    expect(stats).toBeDefined();
    expect(supabase.from).toHaveBeenCalledWith('trend_automation_runs');
    
    // Check if quality score and quota consumed were updated
    const updateCalls = (supabase.from as any)().update.mock.calls;
    const runUpdateCall = updateCalls.find(call => 
      call[0].quality_score !== undefined
    );
    
    expect(runUpdateCall).toBeDefined();
    expect(runUpdateCall[0]).toHaveProperty('quality_score');
    expect(runUpdateCall[0]).toHaveProperty('quota_consumed');
  });
});
