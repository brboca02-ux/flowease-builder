-- Add new semantic fields to user_content_profile
ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS service_groups JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS content_angles TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS diagnostic_queries TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS trend_queries TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS last_trends_reset_at TIMESTAMP WITH TIME ZONE;

-- Trend Automation Settings
CREATE TABLE IF NOT EXISTS public.trend_automation_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE public.trend_automation_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Settings are viewable by everyone" 
ON public.trend_automation_settings FOR SELECT USING (true);

-- Trend Automation Runs
CREATE TABLE IF NOT EXISTS public.trend_automation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    status TEXT NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    ended_at TIMESTAMP WITH TIME ZONE,
    sources_attempted TEXT[] DEFAULT '{}',
    signals_captured INTEGER DEFAULT 0,
    signals_blocked INTEGER DEFAULT 0,
    signals_deduplicated INTEGER DEFAULT 0,
    failures JSONB DEFAULT '[]'::jsonb,
    duration_ms INTEGER,
    trigger_type TEXT DEFAULT 'scheduled'
);

ALTER TABLE public.trend_automation_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Runs are viewable by authenticated users" 
ON public.trend_automation_runs FOR SELECT USING (auth.role() = 'authenticated');

-- Trend Source Quotas
CREATE TABLE IF NOT EXISTS public.trend_source_quotas (
    source TEXT PRIMARY KEY,
    limit_count INTEGER NOT NULL,
    remaining_count INTEGER NOT NULL,
    reset_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    cooldown_until TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT true,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE public.trend_source_quotas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Quotas are viewable by authenticated users" 
ON public.trend_source_quotas FOR SELECT USING (auth.role() = 'authenticated');

-- Trend Quality Metrics
CREATE TABLE IF NOT EXISTS public.trend_quality_metrics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    execution_id UUID REFERENCES public.trend_automation_runs(id),
    niche TEXT,
    quality_score INTEGER,
    semantic_coverage DOUBLE PRECISION,
    noise_ratio DOUBLE PRECISION,
    avg_semantic_score DOUBLE PRECISION,
    avg_match_score DOUBLE PRECISION,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE public.trend_quality_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Metrics are viewable by authenticated users" 
ON public.trend_quality_metrics FOR SELECT USING (auth.role() = 'authenticated');

-- Trend Automation Alerts
CREATE TABLE IF NOT EXISTS public.trend_automation_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    severity TEXT NOT NULL,
    type TEXT NOT NULL,
    message TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    is_resolved BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

ALTER TABLE public.trend_automation_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Alerts are viewable by authenticated users" 
ON public.trend_automation_alerts FOR SELECT USING (auth.role() = 'authenticated');

-- Seed initial settings
INSERT INTO public.trend_automation_settings (key, value)
VALUES 
('global_capture_active', 'false'::jsonb),
('sla_thresholds', '{"max_duration_ms": 60000, "min_quality_score": 60, "max_failure_rate": 0.3}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Seed initial quotas
INSERT INTO public.trend_source_quotas (source, limit_count, remaining_count, reset_at)
VALUES 
('google_news', 1000, 1000, now()),
('youtube', 500, 500, now()),
('reddit', 300, 300, now()),
('wikimedia', 200, 200, now()),
('stack_exchange', 200, 200, now())
ON CONFLICT (source) DO NOTHING;
