-- Helper to check if session is anonymous
CREATE OR REPLACE FUNCTION public.is_anonymous()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (auth.jwt() ->> 'is_anonymous')::boolean IS TRUE;
END;
$$ LANGUAGE plpgsql STABLE;

-- Ensure anonymous users can access their own drafts/jobs
-- Standard policies already use auth.uid() = user_id, which works for anon.
-- We just need to make sure we're not explicitly blocking anon roles.

-- Allow public read of sanitized system events during maintenance/override
DROP POLICY IF EXISTS "Public view sanitized events" ON public.creative_system_events;
CREATE POLICY "Public view sanitized events" 
ON public.creative_system_events 
FOR SELECT 
USING (public.can_read_admin_data());

-- Ensure system health logs are readable by anyone during override
DROP POLICY IF EXISTS "Public view health logs during override" ON public.system_health_logs;
CREATE POLICY "Public view health logs during override"
ON public.system_health_logs
FOR SELECT
USING (public.can_read_admin_data());
