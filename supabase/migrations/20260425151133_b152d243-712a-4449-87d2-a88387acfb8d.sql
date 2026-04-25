ALTER TABLE public.creative_jobs ADD COLUMN IF NOT EXISTS slot_index INTEGER;
ALTER TABLE public.creative_jobs ADD COLUMN IF NOT EXISTS variation TEXT;
