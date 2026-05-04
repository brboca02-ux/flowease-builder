-- Add missing fields to user_content_profile
ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS service_topics TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS content_angles TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS diagnostic_queries TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS trend_queries TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS template_topics TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS cta_suggestions TEXT[] DEFAULT '{}';

-- Re-enable RLS is not needed if it's already on, but let's ensure it.
ALTER TABLE public.user_content_profile ENABLE ROW LEVEL SECURITY;
