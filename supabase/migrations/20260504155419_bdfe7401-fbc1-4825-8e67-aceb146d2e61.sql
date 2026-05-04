-- Fix RLS for trend_automation_runs
ALTER TABLE public.trend_automation_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "System can insert automation runs" ON public.trend_automation_runs;
CREATE POLICY "System can insert automation runs" ON public.trend_automation_runs 
FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "System can update automation runs" ON public.trend_automation_runs;
CREATE POLICY "System can update automation runs" ON public.trend_automation_runs 
FOR UPDATE USING (true);

-- Fix RLS for trend_capture_logs
ALTER TABLE public.trend_capture_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "System can insert capture logs" ON public.trend_capture_logs;
CREATE POLICY "System can insert capture logs" ON public.trend_capture_logs 
FOR INSERT WITH CHECK (true);

-- Fix RLS for trend_automation_alerts
ALTER TABLE public.trend_automation_alerts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "System can insert alerts" ON public.trend_automation_alerts;
CREATE POLICY "System can insert alerts" ON public.trend_automation_alerts 
FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Users can view alerts" ON public.trend_automation_alerts;
CREATE POLICY "Users can view alerts" ON public.trend_automation_alerts 
FOR SELECT USING (true);
