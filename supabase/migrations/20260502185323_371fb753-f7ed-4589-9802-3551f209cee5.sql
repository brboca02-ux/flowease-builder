ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS confirmed_fields TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS is_adapted BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS adapted_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS fields_metadata JSONB DEFAULT '{}'::jsonb;

-- Update existing confirmed profiles (if any were already complete)
UPDATE public.user_content_profile 
SET is_adapted = true, adapted_at = now() 
WHERE profile_completeness >= 80 AND is_adapted = false;
