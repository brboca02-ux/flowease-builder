-- 1. Adicionar idempotency_key
ALTER TABLE public.creative_batches ADD COLUMN IF NOT EXISTS idempotency_key TEXT UNIQUE;

-- 2. Refinar RLS
DROP POLICY IF EXISTS "System can insert health logs" ON public.system_health_logs;
CREATE POLICY "System can insert health logs" ON public.system_health_logs FOR INSERT WITH CHECK (auth.role() = 'service_role' OR auth.uid() IS NOT NULL);

-- 3. Auditoria e Reconciliação Automática
CREATE OR REPLACE FUNCTION public.audit_and_reconcile_drafts()
RETURNS TRIGGER AS $$
BEGIN
  -- Se o draft está gerando mas não tem batch, reverter para pronto
  IF NEW.pipeline_stage = 'generating' AND NEW.batch_id IS NULL THEN
    NEW.pipeline_stage := 'ready_for_generation';
    NEW.last_ai_error := 'Batch perdido detectado e draft resetado pela auditoria.';
  END IF;

  -- Se aprovado sem thumbnail/output, marcar erro
  IF NEW.pipeline_stage = 'approved' AND (NEW.thumbnail IS NULL OR NEW.thumbnail = '') THEN
    -- Apenas se for uma tentativa de transição para aprovado
    IF OLD.pipeline_stage IS DISTINCT FROM NEW.pipeline_stage THEN
        NEW.pipeline_stage := 'failed';
        NEW.last_ai_error := 'Aprovado sem conteúdo válido detectado.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_drafts ON public.creative_drafts;
CREATE TRIGGER trg_audit_drafts
BEFORE UPDATE ON public.creative_drafts
FOR EACH ROW
EXECUTE FUNCTION public.audit_and_reconcile_drafts();

-- 4. Função para Rollback de Versão
CREATE OR REPLACE FUNCTION public.rollback_draft_version(p_version_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_draft_id UUID;
  v_copy TEXT;
  v_title TEXT;
BEGIN
  SELECT draft_id, copy, title INTO v_draft_id, v_copy, v_title
  FROM public.creative_draft_versions
  WHERE id = p_version_id AND user_id = auth.uid();

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  UPDATE public.creative_drafts
  SET copy = v_copy,
      title = v_title,
      updated_at = now()
  WHERE id = v_draft_id;

  RETURN TRUE;
END;
$$;
