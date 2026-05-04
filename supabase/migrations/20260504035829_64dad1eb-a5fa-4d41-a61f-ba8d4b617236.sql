-- Policies for trend_capture_logs
ALTER TABLE public.trend_capture_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert their own trend logs"
ON public.trend_capture_logs
FOR INSERT
WITH CHECK (auth.uid() = profile_id OR profile_id IS NULL);

-- Policies for trend_automation_runs
ALTER TABLE public.trend_automation_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert their own automation runs"
ON public.trend_automation_runs
FOR INSERT
WITH CHECK (true); -- Allow system/authenticated to record runs

CREATE POLICY "Users can update their own automation runs"
ON public.trend_automation_runs
FOR UPDATE
USING (true);

-- Policies for trend_source_quotas
ALTER TABLE public.trend_source_quotas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated to update quotas"
ON public.trend_source_quotas
FOR UPDATE
USING (auth.role() = 'authenticated' OR auth.role() = 'service_role');
