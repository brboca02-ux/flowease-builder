-- Adiciona campos para o modo de geração assistida
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS is_assisted_mode BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS headline_draft TEXT,
ADD COLUMN IF NOT EXISTS hook_draft TEXT,
ADD COLUMN IF NOT EXISTS caption_draft TEXT,
ADD COLUMN IF NOT EXISTS is_human_confirmed BOOLEAN DEFAULT false;

-- Comentários para documentação
COMMENT ON COLUMN public.creative_drafts.is_assisted_mode IS 'Indica se o rascunho está em modo de geração assistida (requer revisão humana de blocos)';
COMMENT ON COLUMN public.creative_drafts.is_human_confirmed IS 'Indica se os blocos (headline, hook, legenda) foram confirmados por um humano';
