ALTER TABLE public.creative_jobs ADD COLUMN IF NOT EXISTS provider TEXT;
ALTER TABLE public.creative_jobs ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.creative_jobs ADD COLUMN IF NOT EXISTS completed_at TIMESTAMP WITH TIME ZONE;

-- Garantir que as colunas de progresso existam em creative_batches se necessário
ALTER TABLE public.creative_batches ADD COLUMN IF NOT EXISTS completed_jobs INTEGER DEFAULT 0;
ALTER TABLE public.creative_batches ADD COLUMN IF NOT EXISTS failed_jobs INTEGER DEFAULT 0;
