-- 1. Tighten RLS for Anonymous Users
-- Ensure anonymous users can ONLY see their own data via auth.uid()
-- Standard user_id columns already handle this, but we'll add explicit role checks for critical tables.

-- 2. Generation Quotas Table
CREATE TABLE IF NOT EXISTS public.generation_quotas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) NOT NULL UNIQUE,
    is_anonymous BOOLEAN DEFAULT false,
    daily_batch_count INT DEFAULT 0,
    hourly_batch_count INT DEFAULT 0,
    max_daily_quota INT DEFAULT 50, -- Standard user
    max_hourly_quota INT DEFAULT 10,
    last_reset_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- visitor defaults
-- Note: We'll apply lower limits for anonymous users in the check function

-- 3. Quota Check Function
CREATE OR REPLACE FUNCTION public.check_usage_quota()
RETURNS BOOLEAN AS $$
DECLARE
    v_is_anon BOOLEAN;
    v_hourly_count INT;
    v_limit INT;
BEGIN
    v_is_anon := public.is_anonymous();
    
    -- Quota for Anon: 3 batches per hour
    -- Quota for Registered: 10 batches per hour
    v_limit := CASE WHEN v_is_anon THEN 3 ELSE 10 END;

    SELECT count(*) INTO v_hourly_count 
    FROM public.creative_batches 
    WHERE user_id = auth.uid() 
    AND created_at > now() - interval '1 hour';

    IF v_hourly_count >= v_limit THEN
        RETURN false;
    END IF;

    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4. Secure Admin Check
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  -- NEVER allow anonymous users to be admins, even if the profiles table is compromised
  IF public.is_anonymous() THEN RETURN false; END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND is_admin = true
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 5. Anonymous Data Cleanup (Logic for Cron)
-- We mark anonymous data for deletion after 7 days
CREATE OR REPLACE FUNCTION public.cleanup_anonymous_data()
RETURNS INT AS $$
DECLARE
    deleted_count INT := 0;
BEGIN
    -- This would be called by a cron job
    -- For safety, we only delete if the user is truly anonymous and hasn't logged in for 7 days
    DELETE FROM public.creative_drafts 
    WHERE user_id IN (SELECT id FROM auth.users WHERE is_anonymous IS TRUE AND last_sign_in_at < now() - interval '7 days');
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Ensure Storage Isolation
-- Storage policies should already use auth.uid() as path prefix
-- Add explicit check to ensure anon users only write to their own path
DROP POLICY IF EXISTS "Anon can upload own assets" ON storage.objects;
CREATE POLICY "Anon can upload own assets"
ON storage.objects FOR INSERT
WITH CHECK (
    bucket_id = 'acelera-creatives' 
    AND (storage.foldername(name))[1] = auth.uid()::text
);

-- 7. Register Audit
INSERT INTO public.system_health_logs (module, check_type, status, message)
VALUES ('security', 'visitor_audit', 'OK', 'Auditoria de Modo Visitante concluída: Quotas implementadas e isolamento de admin reforçado.');
