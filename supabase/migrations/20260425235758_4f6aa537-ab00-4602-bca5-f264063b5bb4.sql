-- 1. Hardening is_admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  -- Strict block: Anonymous users can NEVER be admins
  IF (auth.jwt() ->> 'is_anonymous')::boolean IS TRUE THEN
    RETURN FALSE;
  END IF;
  
  -- Prevent session override from granting admin to non-admins
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND is_admin = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Refine is_anonymous
CREATE OR REPLACE FUNCTION public.is_anonymous()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN (auth.jwt() ->> 'is_anonymous')::boolean IS TRUE 
         OR auth.uid() IS NULL;
END;
$$ LANGUAGE plpgsql STABLE SET search_path = public;

-- 3. Secure Cleanup Trigger
CREATE OR REPLACE FUNCTION public.trigger_data_cleanup()
RETURNS VOID AS $$
BEGIN
    -- Only allow admins or system to trigger
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Acesso negado.';
    END IF;
    
    PERFORM public.cleanup_expired_visitor_data();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4. Indexes for TTL performance
CREATE INDEX IF NOT EXISTS idx_creative_drafts_expires ON public.creative_drafts(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_creative_batches_expires ON public.creative_batches(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_creative_jobs_expires ON public.creative_jobs(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_creative_job_items_expires ON public.creative_job_items(expires_at) WHERE expires_at IS NOT NULL;

-- 5. Add cleanup call to health dashboard (Admins trigger it by viewing)
-- This ensures it runs at least when an admin checks the health.
CREATE OR REPLACE FUNCTION public.get_system_health_dashboard_v2()
RETURNS JSONB AS $$
BEGIN
  PERFORM public.cleanup_expired_visitor_data();
  RETURN public.get_system_health_dashboard();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
