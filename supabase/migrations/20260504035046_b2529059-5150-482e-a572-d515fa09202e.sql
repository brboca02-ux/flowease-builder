CREATE TABLE IF NOT EXISTS public.trend_source_quotas (
    source TEXT PRIMARY KEY,
    limit_count INTEGER NOT NULL,
    remaining_count INTEGER NOT NULL,
    reset_at TIMESTAMP WITH TIME ZONE NOT NULL,
    cooldown_until TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Initialize defaults
INSERT INTO public.trend_source_quotas (source, limit_count, remaining_count, reset_at)
VALUES 
    ('google_news', 100, 100, now() + interval '24 hours'),
    ('youtube', 50, 50, now() + interval '24 hours'),
    ('reddit', 60, 60, now() + interval '24 hours'),
    ('wikimedia', 200, 200, now() + interval '24 hours'),
    ('stack_exchange', 30, 30, now() + interval '24 hours')
ON CONFLICT (source) DO NOTHING;

-- Enable RLS
ALTER TABLE public.trend_source_quotas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow authenticated to view quotas" ON public.trend_source_quotas FOR SELECT TO authenticated USING (true);
