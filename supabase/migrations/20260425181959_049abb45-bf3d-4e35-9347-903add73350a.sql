-- 1. Versionamento de Drafts
CREATE TABLE IF NOT EXISTS public.creative_draft_versions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  draft_id UUID REFERENCES public.creative_drafts(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES auth.users NOT NULL,
  copy TEXT,
  title TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Index para busca rápida de histórico
CREATE INDEX IF NOT EXISTS idx_creative_draft_versions_draft_id ON public.creative_draft_versions (draft_id);

-- RLS para versões
ALTER TABLE public.creative_draft_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own draft versions" ON public.creative_draft_versions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own draft versions" ON public.creative_draft_versions FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 2. Observabilidade: System Health Logs
CREATE TABLE IF NOT EXISTS public.system_health_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users,
  module TEXT NOT NULL, -- e.g., 'acelera-ia', 'worker', 'api'
  stage TEXT, -- e.g., 'draft_to_batch', 'job_processing'
  event_type TEXT NOT NULL, -- 'error', 'success', 'warning', 'info'
  execution_time_ms INTEGER,
  status_code INTEGER,
  error_code TEXT,
  message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS para health logs (apenas leitura pelo usuário, sistema insere)
ALTER TABLE public.system_health_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own health logs" ON public.system_health_logs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "System can insert health logs" ON public.system_health_logs FOR INSERT WITH CHECK (true);

-- 3. Atualizar creative_drafts com batch_id e campos de resiliência
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS batch_id UUID REFERENCES public.creative_batches(id) ON DELETE SET NULL;

-- 4. Função de Reconciliação Silenciosa
-- Garante que se um job terminou, o draft e o batch reflitam o estado correto.
CREATE OR REPLACE FUNCTION public.reconcile_creative_state()
RETURNS TRIGGER AS $$
BEGIN
  -- Se um job falhou, marcar o draft e o batch
  IF NEW.status = 'failed' THEN
    UPDATE public.creative_drafts 
    SET pipeline_stage = 'failed', 
        last_ai_error = NEW.error_message 
    WHERE id = NEW.draft_id;
  END IF;

  -- Se o batch completou todos os jobs, atualizar status
  IF NEW.status = 'completed' OR NEW.status = 'done' THEN
    UPDATE public.creative_batches
    SET status = 'completed',
        completed_jobs = (SELECT count(*) FROM public.creative_jobs WHERE batch_id = NEW.batch_id AND status IN ('completed', 'done'))
    WHERE id = NEW.batch_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- Trigger para disparar reconciliação após update em jobs
DROP TRIGGER IF EXISTS trg_reconcile_creative_jobs ON public.creative_jobs;
CREATE TRIGGER trg_reconcile_creative_jobs
AFTER UPDATE OF status ON public.creative_jobs
FOR EACH ROW
EXECUTE FUNCTION public.reconcile_creative_state();

-- 5. Snapshot automático ao editar copy (Versionamento)
CREATE OR REPLACE FUNCTION public.snapshot_draft_version()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.copy IS DISTINCT FROM NEW.copy) OR (OLD.title IS DISTINCT FROM NEW.title) THEN
    INSERT INTO public.creative_draft_versions (draft_id, user_id, copy, title, metadata)
    VALUES (NEW.id, NEW.user_id, NEW.copy, NEW.title, NEW.metadata);
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS trg_snapshot_draft ON public.creative_drafts;
CREATE TRIGGER trg_snapshot_draft
BEFORE UPDATE ON public.creative_drafts
FOR EACH ROW
EXECUTE FUNCTION public.snapshot_draft_version();
