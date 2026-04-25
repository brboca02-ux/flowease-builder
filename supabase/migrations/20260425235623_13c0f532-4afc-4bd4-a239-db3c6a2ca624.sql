-- 1. Enable RLS on tables that were missed
ALTER TABLE public.generation_quotas ENABLE ROW LEVEL SECURITY;

-- 2. Add policies for generation_quotas
DROP POLICY IF EXISTS "Users can view their own quotas" ON public.generation_quotas;
CREATE POLICY "Users can view their own quotas" 
ON public.generation_quotas 
FOR SELECT 
USING (auth.uid() = user_id);

-- 3. Fix search_path for functions
ALTER FUNCTION public.is_anonymous() SET search_path = public;
ALTER FUNCTION public.cleanup_expired_visitor_data() SET search_path = public;
ALTER FUNCTION public.migrate_anonymous_data(old_id UUID, new_id UUID) SET search_path = public;
ALTER FUNCTION public.set_anonymous_expiry() SET search_path = public;
ALTER FUNCTION public.is_admin() SET search_path = public;
ALTER FUNCTION public.can_read_admin_data() SET search_path = public;

-- 4. Update visitor_activity_logs to be more flexible
-- Drop policies first to allow type change
DROP POLICY IF EXISTS "Anyone can insert their own activity logs" ON public.visitor_activity_logs;
DROP POLICY IF EXISTS "Users view own activity logs" ON public.visitor_activity_logs;
DROP POLICY IF EXISTS "Admins view all activity logs" ON public.visitor_activity_logs;

ALTER TABLE public.visitor_activity_logs 
ALTER COLUMN session_id TYPE TEXT; 

-- Re-create policies with support for text session_id
CREATE POLICY "Anyone can insert their own activity logs" 
ON public.visitor_activity_logs 
FOR INSERT 
WITH CHECK (auth.uid()::text = session_id OR session_id IS NOT NULL);

CREATE POLICY "Users view own activity logs" 
ON public.visitor_activity_logs 
FOR SELECT 
USING (auth.uid()::text = session_id);

CREATE POLICY "Admins view all activity logs" 
ON public.visitor_activity_logs 
FOR SELECT 
USING (public.is_admin());

-- 5. Add a check for abuse/rate limiting
CREATE OR REPLACE FUNCTION public.check_visitor_abuse(p_ip TEXT, p_fingerprint TEXT)
RETURNS BOOLEAN AS $$
DECLARE
    log_count INTEGER;
BEGIN
    -- Check if more than 50 activities in the last hour from same IP/Fingerprint
    SELECT count(*) INTO log_count 
    FROM public.visitor_activity_logs 
    WHERE (ip_address = p_ip OR fingerprint = p_fingerprint)
    AND created_at > (now() - interval '1 hour');
    
    RETURN log_count > 50;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6. Ensure default deny for anon on sensitive tables
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Profiles are viewable by everyone" 
ON public.profiles 
FOR SELECT 
USING (
    auth.uid() = user_id 
    OR (auth.uid() IS NOT NULL AND NOT (auth.jwt() ->> 'is_anonymous')::boolean AND public.is_admin())
);

-- 7. Add migrated_from_anon to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS migrated_from_anon BOOLEAN DEFAULT FALSE;
