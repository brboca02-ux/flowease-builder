-- Enriquecer user_content_profile com colunas de metadados e controle
ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS profile_completeness INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS pending_fields TEXT[] DEFAULT '{}'::text[],
ADD COLUMN IF NOT EXISTS last_profile_enrichment_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS profile_status TEXT DEFAULT 'pending_review',
ADD COLUMN IF NOT EXISTS profile_source TEXT DEFAULT 'bootstrap',
ADD COLUMN IF NOT EXISTS main_goal TEXT,
ADD COLUMN IF NOT EXISTS short_description TEXT,
ADD COLUMN IF NOT EXISTS primary_cta TEXT,
ADD COLUMN IF NOT EXISTS communication_tone TEXT;

-- Comentários
COMMENT ON COLUMN public.user_content_profile.profile_completeness IS 'Percentual de preenchimento do perfil (0-100)';
COMMENT ON COLUMN public.user_content_profile.pending_fields IS 'Lista de nomes de campos que ainda precisam de atenção';
COMMENT ON COLUMN public.user_content_profile.profile_status IS 'Estado do perfil: active, pending_review, archived';
COMMENT ON COLUMN public.user_content_profile.profile_source IS 'Origem do perfil: bootstrap, site_import, manual';
