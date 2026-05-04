-- Add columns to trend_automation_runs
ALTER TABLE public.trend_automation_runs 
ADD COLUMN IF NOT EXISTS quality_score INTEGER,
ADD COLUMN IF NOT EXISTS quota_consumed JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS next_run_at TIMESTAMP WITH TIME ZONE;

-- Add index for next_run_at
CREATE INDEX IF NOT EXISTS idx_trend_automation_runs_next_run_at ON public.trend_automation_runs(next_run_at);

-- Create a view for operational dashboard if needed, but we'll use direct queries for now.
