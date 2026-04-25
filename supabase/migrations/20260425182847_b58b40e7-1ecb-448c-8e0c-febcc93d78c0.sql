-- 1. Adicionar campos de prioridade e controle
ALTER TABLE public.creative_batches ADD COLUMN IF NOT EXISTS user_priority INTEGER DEFAULT 10;
ALTER TABLE public.creative_jobs ADD COLUMN IF NOT EXISTS priority INTEGER DEFAULT 10;

-- 2. FUNÇÃO: Validar Rate Limit por Usuário
CREATE OR REPLACE FUNCTION public.check_user_generation_limit(p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_batch_count INTEGER;
BEGIN
    -- Limite: máximo de 5 batches por minuto por usuário
    SELECT COUNT(*) INTO v_batch_count
    FROM public.creative_batches
    WHERE user_id = p_user_id
      AND created_at > (now() - interval '1 minute');
      
    IF v_batch_count >= 5 THEN
        RETURN FALSE;
    END IF;
    
    RETURN TRUE;
END;
$$;

-- 3. Atualizar claim_creative_jobs para respeitar prioridade
CREATE OR REPLACE FUNCTION public.claim_creative_jobs(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (job_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH target_jobs AS (
    SELECT id
    FROM public.creative_jobs
    WHERE status IN ('pending', 'retry')
      AND (p_user_id IS NULL OR user_id = p_user_id)
      AND attempts < 3
    ORDER BY priority ASC, created_at ASC -- Prioridade menor (1) processa antes de maior (10)
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.creative_jobs j
  SET status = 'processing',
      started_at = now(),
      attempts = j.attempts + 1,
      updated_at = now()
  FROM target_jobs
  WHERE j.id = target_jobs.id
  RETURNING j.id;
END;
$$;
