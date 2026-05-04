-- Table to track weekly/automated execution runs
CREATE TABLE IF NOT EXISTS public.trend_automation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'running', 'completed', 'failed', 'partial_failure'
    started_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    ended_at TIMESTAMP WITH TIME ZONE,
    sources_attempted JSONB DEFAULT '[]', -- List of source IDs attempted
    signals_captured INTEGER DEFAULT 0,
    signals_blocked INTEGER DEFAULT 0,
    signals_deduplicated INTEGER DEFAULT 0,
    failures JSONB DEFAULT '[]', -- Detailed failures per source
    duration_ms INTEGER,
    trigger_type TEXT DEFAULT 'scheduled', -- 'scheduled', 'manual'
    metadata JSONB DEFAULT '{}'
);

-- Add execution_id to link logs to runs
ALTER TABLE public.trend_capture_logs 
ADD COLUMN IF NOT EXISTS execution_id UUID REFERENCES public.trend_automation_runs(id);

-- Add fingerprint for idempotency
ALTER TABLE public.trend_capture_logs 
ADD COLUMN IF NOT EXISTS fingerprint TEXT;

-- Index for deduplication lookups
CREATE INDEX IF NOT EXISTS idx_trend_capture_fingerprint ON public.trend_capture_logs(fingerprint);
CREATE INDEX IF NOT EXISTS idx_trend_capture_execution ON public.trend_capture_logs(execution_id);

-- Enable RLS
ALTER TABLE public.trend_automation_runs ENABLE ROW LEVEL SECURITY;

-- Simple policies
CREATE POLICY "Allow authenticated to view runs" 
ON public.trend_automation_runs FOR SELECT 
TO authenticated 
USING (true);

-- Function to clean old runs (optional, but good practice)
CREATE OR REPLACE FUNCTION clean_old_trend_runs() RETURNS void AS $$
BEGIN
    DELETE FROM public.trend_automation_runs WHERE started_at < now() - interval '90 days';
END;
$$ LANGUAGE plpgsql;
