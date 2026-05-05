ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS persona TEXT,
ADD COLUMN IF NOT EXISTS visual_aesthetic TEXT,
ADD COLUMN IF NOT EXISTS editorial_pillars TEXT[];

COMMENT ON COLUMN public.user_content_profile.persona IS 'Detailed description of the ideal customer persona.';
COMMENT ON COLUMN public.user_content_profile.visual_aesthetic IS 'Visual style and aesthetic guidelines (e.g., minimalist, bold, dark).';
COMMENT ON COLUMN public.user_content_profile.editorial_pillars IS 'Strategic content pillars (e.g., authority, lifestyle, sales).';