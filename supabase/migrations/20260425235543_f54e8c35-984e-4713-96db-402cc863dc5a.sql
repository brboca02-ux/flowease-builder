-- 1. Add new columns to existing tables
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS migrated_from_anon BOOLEAN DEFAULT FALSE;

ALTER TABLE public.creative_batches 
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS migrated_from_anon BOOLEAN DEFAULT FALSE;

ALTER TABLE public.creative_jobs 
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS migrated_from_anon BOOLEAN DEFAULT FALSE;

ALTER TABLE public.creative_job_items 
ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS migrated_from_anon BOOLEAN DEFAULT FALSE;

-- 2. Create visitor_activity_logs table
CREATE TABLE IF NOT EXISTS public.visitor_activity_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID DEFAULT auth.uid(),
    action TEXT NOT NULL,
    resource_type TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    ip_address TEXT,
    fingerprint TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS on the new table
ALTER TABLE public.visitor_activity_logs ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone can insert their own logs (anon or auth)
CREATE POLICY "Anyone can insert their own activity logs" 
ON public.visitor_activity_logs 
FOR INSERT 
WITH CHECK (auth.uid() = session_id);

-- Policy: Users can only see their own logs
CREATE POLICY "Users view own activity logs" 
ON public.visitor_activity_logs 
FOR SELECT 
USING (auth.uid() = session_id);

-- Policy: Admins can see all logs
CREATE POLICY "Admins view all activity logs" 
ON public.visitor_activity_logs 
FOR SELECT 
USING (public.is_admin());

-- 3. Hardening RLS for existing tables to explicitly handle Anon vs Auth
-- Drafts
DROP POLICY IF EXISTS "Users can manage their own drafts" ON public.creative_drafts;
CREATE POLICY "Users can manage their own drafts" 
ON public.creative_drafts 
FOR ALL 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Batches
DROP POLICY IF EXISTS "Users can manage their own batches" ON public.creative_batches;
CREATE POLICY "Users can manage their own batches" 
ON public.creative_batches 
FOR ALL 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Jobs
DROP POLICY IF EXISTS "Users can manage their own jobs" ON public.creative_jobs;
CREATE POLICY "Users can manage their own jobs" 
ON public.creative_jobs 
FOR ALL 
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Job Items
DROP POLICY IF EXISTS "Users can manage their own job items" ON public.creative_job_items;
CREATE POLICY "Users can manage their own job items" 
ON public.creative_job_items 
FOR ALL 
USING (
    EXISTS (
        SELECT 1 FROM public.creative_jobs j 
        WHERE j.id = creative_job_items.job_id AND j.user_id = auth.uid()
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.creative_jobs j 
        WHERE j.id = creative_job_items.job_id AND j.user_id = auth.uid()
    )
);

-- 4. TTL Cleanup Function
CREATE OR REPLACE FUNCTION public.cleanup_expired_visitor_data()
RETURNS VOID AS $$
BEGIN
    -- Delete from job items first (FK dependency)
    DELETE FROM public.creative_job_items WHERE expires_at < now();
    DELETE FROM public.creative_jobs WHERE expires_at < now();
    DELETE FROM public.creative_batches WHERE expires_at < now();
    DELETE FROM public.creative_drafts WHERE expires_at < now();
    
    -- Cleanup logs older than 30 days
    DELETE FROM public.visitor_activity_logs WHERE created_at < (now() - interval '30 days');
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Migration Helper Function
CREATE OR REPLACE FUNCTION public.migrate_anonymous_data(old_id UUID, new_id UUID)
RETURNS VOID AS $$
BEGIN
    -- Update all related tables
    UPDATE public.creative_drafts SET user_id = new_id, migrated_from_anon = TRUE WHERE user_id = old_id;
    UPDATE public.creative_batches SET user_id = new_id, migrated_from_anon = TRUE WHERE user_id = old_id;
    UPDATE public.creative_jobs SET user_id = new_id, migrated_from_anon = TRUE WHERE user_id = old_id;
    -- Job items usually follow the job user_id implicitly via RLS but if they have their own user_id column we'd update it too.
    -- Assuming they link via job_id which we didn't change.
    
    -- Update quotas
    UPDATE public.generation_quotas SET user_id = new_id, is_anonymous = FALSE WHERE user_id = old_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 6. Trigger to set default expires_at for anonymous users (e.g., 7 days)
CREATE OR REPLACE FUNCTION public.set_anonymous_expiry()
RETURNS TRIGGER AS $$
BEGIN
    IF public.is_anonymous() AND NEW.expires_at IS NULL THEN
        NEW.expires_at := now() + interval '7 days';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_set_expiry_drafts ON public.creative_drafts;
CREATE TRIGGER tr_set_expiry_drafts
BEFORE INSERT ON public.creative_drafts
FOR EACH ROW EXECUTE FUNCTION public.set_anonymous_expiry();

DROP TRIGGER IF EXISTS tr_set_expiry_batches ON public.creative_batches;
CREATE TRIGGER tr_set_expiry_batches
BEFORE INSERT ON public.creative_batches
FOR EACH ROW EXECUTE FUNCTION public.set_anonymous_expiry();

DROP TRIGGER IF EXISTS tr_set_expiry_jobs ON public.creative_jobs;
CREATE TRIGGER tr_set_expiry_jobs
BEFORE INSERT ON public.creative_jobs
FOR EACH ROW EXECUTE FUNCTION public.set_anonymous_expiry();
