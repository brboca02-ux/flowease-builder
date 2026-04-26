-- 1. Security Hardening for Functions
ALTER FUNCTION public.migrate_anonymous_data(uuid, uuid) SET search_path = public, auth;
ALTER FUNCTION public.check_visitor_abuse(text, text) SET search_path = public;

-- 2. Explicitly ensure RLS on visitor_activity_logs with correct type casting
ALTER TABLE public.visitor_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can insert their own logs" ON public.visitor_activity_logs;
CREATE POLICY "Users can insert their own logs" 
ON public.visitor_activity_logs 
FOR INSERT 
WITH CHECK (auth.uid()::text = session_id);

DROP POLICY IF EXISTS "Users can view their own logs" ON public.visitor_activity_logs;
CREATE POLICY "Users can view their own logs" 
ON public.visitor_activity_logs 
FOR SELECT 
USING (auth.uid()::text = session_id);
