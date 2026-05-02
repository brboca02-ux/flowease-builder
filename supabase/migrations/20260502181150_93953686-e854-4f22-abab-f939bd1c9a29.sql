-- Adicionar colunas de status e histórico para importação de site
ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS site_import_status TEXT DEFAULT 'idle',
ADD COLUMN IF NOT EXISTS site_import_history JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS company_name TEXT,
ADD COLUMN IF NOT EXISTS core_offer TEXT,
ADD COLUMN IF NOT EXISTS services_list TEXT[],
ADD COLUMN IF NOT EXISTS keywords TEXT[],
ADD COLUMN IF NOT EXISTS suggested_cta TEXT;

-- Comentários para documentação
COMMENT ON COLUMN public.user_content_profile.site_import_status IS 'Status da última importação: idle, processing, completed, failed';
COMMENT ON COLUMN public.user_content_profile.site_import_history IS 'Histórico de importações: array de objetos {url, timestamp, status, mode, fields_updated}';
