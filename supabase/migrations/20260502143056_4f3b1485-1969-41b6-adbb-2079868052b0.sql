-- Adiciona campos de inteligência de mercado à tabela creative_drafts
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS content_source TEXT DEFAULT 'classic', -- 'classic', 'market', 'hybrid'
ADD COLUMN IF NOT EXISTS market_insight_type TEXT,
ADD COLUMN IF NOT EXISTS niche_name TEXT,
ADD COLUMN IF NOT EXISTS market_score INTEGER,
ADD COLUMN IF NOT EXISTS tam_value TEXT,
ADD COLUMN IF NOT EXISTS sam_value TEXT,
ADD COLUMN IF NOT EXISTS som_value TEXT,
ADD COLUMN IF NOT EXISTS growth_projection TEXT,
ADD COLUMN IF NOT EXISTS subniche_detected TEXT,
ADD COLUMN IF NOT EXISTS revenue_potential TEXT,
ADD COLUMN IF NOT EXISTS local_opportunity_context TEXT;

-- Comentários para documentação
COMMENT ON COLUMN public.creative_drafts.content_source IS 'Origem do conteúdo: classic (presença digital), market (insights de mercado), hybrid (ambos)';
COMMENT ON COLUMN public.creative_drafts.market_insight_type IS 'Tipo de insight de mercado (ex: validação de nicho, oportunidade local)';
