-- Ensure creative_jobs has necessary columns if they don't exist (most already do)
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'creative_jobs' AND column_name = 'prompt_version') THEN
        ALTER TABLE public.creative_jobs ADD COLUMN prompt_version TEXT DEFAULT '1.0.0';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'creative_jobs' AND column_name = 'prompt_hash') THEN
        ALTER TABLE public.creative_jobs ADD COLUMN prompt_hash TEXT;
    END IF;
END $$;

-- Create a table for prompt versioning and history
CREATE TABLE IF NOT EXISTS public.creative_prompt_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    batch_id UUID REFERENCES public.creative_batches(id) ON DELETE CASCADE,
    user_id UUID REFERENCES auth.users(id),
    prompt_text TEXT NOT NULL,
    prompt_hash TEXT NOT NULL,
    version_label TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.creative_prompt_versions ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own prompt versions"
ON public.creative_prompt_versions FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own prompt versions"
ON public.creative_prompt_versions FOR INSERT
WITH CHECK (auth.uid() = user_id);

-- Add index
CREATE INDEX IF NOT EXISTS idx_prompt_versions_batch ON public.creative_prompt_versions(batch_id);
CREATE INDEX IF NOT EXISTS idx_prompt_versions_hash ON public.creative_prompt_versions(prompt_hash);
