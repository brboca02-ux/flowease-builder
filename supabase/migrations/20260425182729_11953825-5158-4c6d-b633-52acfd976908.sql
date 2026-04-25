-- 1. DEAD LETTER QUEUE (DLQ)
CREATE TABLE IF NOT EXISTS public.creative_jobs_dlq (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  original_job_id UUID,
  batch_id UUID,
  user_id UUID,
  payload JSONB,
  error_log JSONB,
  reason TEXT,
  retry_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 2. EVENT SOURCING LEVE (Eventos Imutáveis)
CREATE TABLE IF NOT EXISTS public.creative_system_events (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL, -- draft_created, batch_started, job_failed, etc.
  aggregate_id UUID NOT NULL, -- draft_id ou batch_id
  user_id UUID,
  payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_creative_system_events_aggregate ON public.creative_system_events(aggregate_id);

-- 3. CIRCUIT BREAKER: Ajustar colunas existentes e adicionar lógica
ALTER TABLE public.ai_provider_health 
ADD COLUMN IF NOT EXISTS success_rate FLOAT DEFAULT 1.0,
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT now();

-- 4. FUNÇÃO: Health Score dinâmico
CREATE OR REPLACE VIEW public.v_system_health_metrics AS
SELECT 
    module,
    COUNT(*) FILTER (WHERE event_type = 'success') as successes,
    COUNT(*) FILTER (WHERE event_type = 'error') as errors,
    AVG(execution_time_ms) as avg_latency,
    (COUNT(*) FILTER (WHERE event_type = 'success')::FLOAT / GREATEST(COUNT(*), 1)) as health_score
FROM public.system_health_logs
WHERE created_at > now() - interval '1 hour'
GROUP BY module;

-- 5. FUNÇÃO: Registrar erro no Circuit Breaker
CREATE OR REPLACE FUNCTION public.track_provider_error_v2(p_provider TEXT, p_error_msg TEXT)
RETURNS VOID AS $$
BEGIN
    UPDATE public.ai_provider_health
    SET error_count = error_count + 1,
        last_error_at = now(),
        status = CASE WHEN error_count + 1 >= 5 THEN 'error_429' ELSE 'error_500' END,
        cooldown_until = CASE WHEN error_count + 1 >= 5 THEN now() + interval '5 minutes' ELSE now() + interval '1 minute' END,
        updated_at = now()
    WHERE provider_name = p_provider;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 6. TRIGGER: Mover para DLQ após falha máxima
CREATE OR REPLACE FUNCTION public.move_job_to_dlq()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.attempts >= 3 AND NEW.status = 'failed' THEN
        INSERT INTO public.creative_jobs_dlq (original_job_id, batch_id, user_id, payload, error_log, reason)
        VALUES (NEW.id, NEW.batch_id, NEW.user_id, row_to_json(NEW), jsonb_build_object('error', NEW.error_message), 'Max attempts reached');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_job_dlq ON public.creative_jobs;
CREATE TRIGGER trg_job_dlq 
AFTER UPDATE OF status ON public.creative_jobs
FOR EACH ROW WHEN (NEW.status = 'failed')
EXECUTE FUNCTION public.move_job_to_dlq();

-- 7. TRIGGER: Logar eventos críticos de rascunho
CREATE OR REPLACE FUNCTION public.log_draft_event()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.pipeline_stage IS DISTINCT FROM NEW.pipeline_stage THEN
        INSERT INTO public.creative_system_events (event_type, aggregate_id, user_id, payload)
        VALUES ('draft_stage_changed', NEW.id, NEW.user_id, jsonb_build_object('from', OLD.pipeline_stage, 'to', NEW.pipeline_stage));
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_draft_event_log ON public.creative_drafts;
CREATE TRIGGER trg_draft_event_log
AFTER UPDATE OF pipeline_stage ON public.creative_drafts
FOR EACH ROW
EXECUTE FUNCTION public.log_draft_event();
