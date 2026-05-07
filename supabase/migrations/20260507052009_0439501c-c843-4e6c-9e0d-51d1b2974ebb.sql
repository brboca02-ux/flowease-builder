-- Adiciona colunas de contexto de tendência ao perfil de conteúdo
ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS trend_context JSONB DEFAULT '[]'::jsonb,
ADD COLUMN IF NOT EXISTS last_trend_sync_at TIMESTAMP WITH TIME ZONE;

-- Adiciona rastreamento de origem de tendências aos rascunhos
ALTER TABLE public.creative_drafts
ADD COLUMN IF NOT EXISTS source_trend_id UUID REFERENCES public.trend_items(id),
ADD COLUMN IF NOT EXISTS is_viral_opportunity BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS batch_generation_metadata JSONB DEFAULT '{}'::jsonb;

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_creative_drafts_source_trend ON public.creative_drafts(source_trend_id);
CREATE INDEX IF NOT EXISTS idx_creative_drafts_is_viral ON public.creative_drafts(is_viral_opportunity) WHERE is_viral_opportunity = true;

-- Comentários explicativos
COMMENT ON COLUMN public.user_content_profile.trend_context IS 'Sinais de tendências globais injetados no DNA da marca.';
COMMENT ON COLUMN public.creative_drafts.source_trend_id IS 'ID da tendência que originou este rascunho.';
COMMENT ON COLUMN public.creative_drafts.batch_generation_metadata IS 'Metadados usados para geração em lote de rascunhos a partir de tendências.';