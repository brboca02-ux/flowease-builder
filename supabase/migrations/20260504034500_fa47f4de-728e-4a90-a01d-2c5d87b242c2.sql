-- Create audit table for trend capture signals
CREATE TABLE IF NOT EXISTS public.trend_capture_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    profile_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    signal_id TEXT,
    source TEXT NOT NULL,
    title TEXT,
    summary TEXT,
    url TEXT,
    matched_terms TEXT[],
    semantic_score FLOAT DEFAULT 0,
    profile_match_score FLOAT DEFAULT 0,
    source_confidence FLOAT DEFAULT 0,
    accepted BOOLEAN DEFAULT false,
    rejection_reason TEXT,
    fallback_applied BOOLEAN DEFAULT false,
    raw_payload JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.trend_capture_logs ENABLE ROW LEVEL SECURITY;

-- Create policies (allowing service role and the profile owner to read)
CREATE POLICY "Users can view their own trend logs"
ON public.trend_capture_logs FOR SELECT
USING (auth.uid() = profile_id);

-- Index for diagnostics performance
CREATE INDEX IF NOT EXISTS idx_trend_logs_profile_id ON public.trend_capture_logs(profile_id);
CREATE INDEX IF NOT EXISTS idx_trend_logs_created_at ON public.trend_capture_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_trend_logs_accepted ON public.trend_capture_logs(accepted);