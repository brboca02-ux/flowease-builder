-- 1. Adicionar pipeline_stage na creative_drafts
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS pipeline_stage TEXT DEFAULT 'draft' CHECK (pipeline_stage IN ('draft', 'ready_for_generation', 'generating', 'review', 'approved', 'scheduled', 'failed'));

-- 2. Adicionar coluna de metadados se não existir para salvar edições manuais e seleções de template
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

-- 3. Índices para busca rápida por estágio
CREATE INDEX IF NOT EXISTS idx_creative_drafts_pipeline_stage ON public.creative_drafts(pipeline_stage);
CREATE INDEX IF NOT EXISTS idx_creative_drafts_user_id ON public.creative_drafts(user_id);

-- 4. Migrar dados existentes para o estágio draft
UPDATE public.creative_drafts 
SET pipeline_stage = 'draft' 
WHERE pipeline_stage IS NULL;

-- 5. Garantir RLS (já deve estar habilitado, mas reforçando políticas para o novo campo)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'creative_drafts' AND policyname = 'Users can view their own creative drafts'
    ) THEN
        CREATE POLICY "Users can view their own creative drafts" 
        ON public.creative_drafts 
        FOR SELECT 
        USING (auth.uid() = user_id);
    END IF;
    
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies 
        WHERE tablename = 'creative_drafts' AND policyname = 'Users can update their own creative drafts'
    ) THEN
        CREATE POLICY "Users can update their own creative drafts" 
        ON public.creative_drafts 
        FOR UPDATE 
        USING (auth.uid() = user_id);
    END IF;
END $$;
