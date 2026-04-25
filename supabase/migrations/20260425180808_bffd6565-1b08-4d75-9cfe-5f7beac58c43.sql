-- 1. Remover restrições de check obsoletas que impedem a migração unificada
ALTER TABLE public.creative_drafts DROP CONSTRAINT IF EXISTS creative_drafts_origin_screen_check;
ALTER TABLE public.creative_drafts DROP CONSTRAINT IF EXISTS creative_drafts_pipeline_stage_check;
ALTER TABLE public.creative_drafts DROP CONSTRAINT IF EXISTS creative_drafts_status_check;

-- 2. Tornar colunas opcionais para permitir a migração
ALTER TABLE public.creative_drafts ALTER COLUMN origin_screen DROP NOT NULL;
ALTER TABLE public.creative_drafts ALTER COLUMN product_info DROP NOT NULL;
ALTER TABLE public.creative_drafts ALTER COLUMN base_prompt DROP NOT NULL;

-- 3. Evoluir a tabela creative_drafts para ser a SSOT (Single Source of Truth)
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS title TEXT,
ADD COLUMN IF NOT EXISTS copy TEXT,
ADD COLUMN IF NOT EXISTS thumbnail TEXT,
ADD COLUMN IF NOT EXISTS format TEXT,
ADD COLUMN IF NOT EXISTS category TEXT,
ADD COLUMN IF NOT EXISTS prompt TEXT,
ADD COLUMN IF NOT EXISTS prompt_auto_generated BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS score INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS score_tone TEXT,
ADD COLUMN IF NOT EXISTS cta TEXT,
ADD COLUMN IF NOT EXISTS offer TEXT,
ADD COLUMN IF NOT EXISTS creative_type TEXT,
ADD COLUMN IF NOT EXISTS alerts TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS suggestions TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS regen_count INTEGER DEFAULT 0,
ADD COLUMN IF NOT EXISTS copy_history TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS variant_copy TEXT,
ADD COLUMN IF NOT EXISTS selected_variant TEXT,
ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS schedule_payload JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS creative_variation JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS creative_options JSONB DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS user_locked BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS content_hash TEXT,
ADD COLUMN IF NOT EXISTS ai_cooldown_until TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS last_ai_error TEXT,
ADD COLUMN IF NOT EXISTS fallback_count INTEGER DEFAULT 0;

-- 4. Migrar rascunhos existentes de instagram_posts para creative_drafts
INSERT INTO public.creative_drafts (
  user_id,
  source_post_id,
  origin_screen,
  title,
  copy,
  thumbnail,
  format,
  category,
  score,
  score_tone,
  pipeline_stage,
  status,
  created_at,
  updated_at,
  idempotency_key
)
SELECT 
  user_id,
  id,
  'manual',
  COALESCE(title, 'Rascunho Migrado'),
  COALESCE(caption, ''),
  media_url,
  CASE 
    WHEN post_type::text = 'reel' THEN 'Reels'
    WHEN post_type::text = 'carousel' THEN 'Carrossel'
    ELSE 'Instagram Feed'
  END,
  'Geral',
  COALESCE(quality_score, 0),
  'medium',
  'draft',
  'ready',
  created_at,
  updated_at,
  'migrated_' || id
FROM public.instagram_posts
WHERE status::text = 'draft'
ON CONFLICT (idempotency_key) DO NOTHING;

-- 5. Criar tabela de logs de erro de IA
CREATE TABLE IF NOT EXISTS public.ai_error_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,
  item_id UUID,
  block_id TEXT,
  status_code INTEGER,
  error_type TEXT NOT NULL,
  provider_status TEXT,
  fallback_used BOOLEAN DEFAULT false,
  retry_after_seconds INTEGER,
  message TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE public.ai_error_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view their own ai logs" ON public.ai_error_logs;
CREATE POLICY "Users can view their own ai logs" ON public.ai_error_logs FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Users can insert their own ai logs" ON public.ai_error_logs;
CREATE POLICY "Users can insert their own ai logs" ON public.ai_error_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Índices
CREATE INDEX IF NOT EXISTS idx_creative_drafts_content_hash ON public.creative_drafts (content_hash);
CREATE INDEX IF NOT EXISTS idx_creative_drafts_idempotency ON public.creative_drafts (idempotency_key);
