-- 1. Estrutura Adicional para Controle
ALTER TABLE public.creative_batches ADD COLUMN IF NOT EXISTS parent_batch_id UUID REFERENCES public.creative_batches(id);
ALTER TABLE public.creative_jobs ADD COLUMN IF NOT EXISTS deadline_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.creative_drafts ADD COLUMN IF NOT EXISTS confidence_score FLOAT DEFAULT 1.0;

-- 2. FUNÇÃO: Reprocessamento Inteligente de DLQ
CREATE OR REPLACE FUNCTION public.reprocess_dlq_jobs(
    p_batch_id UUID DEFAULT NULL,
    p_error_type TEXT DEFAULT NULL,
    p_force_provider TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_count INTEGER := 0;
    v_job_record RECORD;
BEGIN
    FOR v_job_record IN 
        SELECT * FROM public.creative_jobs_dlq 
        WHERE (p_batch_id IS NULL OR batch_id = p_batch_id)
          AND (p_error_type IS NULL OR reason LIKE '%' || p_error_type || '%')
    LOOP
        -- Reinserir na fila principal
        INSERT INTO public.creative_jobs (
            user_id, batch_id, draft_id, slot_index, prompt, variation, 
            status, priority, attempts, deadline_at
        )
        SELECT 
            user_id, batch_id, draft_id, slot_index, prompt, variation,
            'pending', 1, 0, now() + interval '5 minutes'
        FROM public.creative_jobs 
        WHERE id = v_job_record.original_job_id;

        -- Registrar Evento
        INSERT INTO public.creative_system_events (event_type, aggregate_id, user_id, payload)
        VALUES ('job_reprocessed_from_dlq', v_job_record.batch_id, v_job_record.user_id, 
                jsonb_build_object('original_job_id', v_job_record.original_job_id, 'forced_provider', p_force_provider));

        -- Remover da DLQ
        DELETE FROM public.creative_jobs_dlq WHERE id = v_job_record.id;
        v_count := v_count + 1;
    END LOOP;

    RETURN v_count;
END;
$$;

-- 3. FUNÇÃO: Replay de Lote
CREATE OR REPLACE FUNCTION public.replay_batch(p_batch_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_old_batch RECORD;
    v_new_batch_id UUID;
BEGIN
    SELECT * INTO v_old_batch FROM public.creative_batches WHERE id = p_batch_id;
    
    IF NOT FOUND THEN RETURN NULL; END IF;

    -- Criar novo batch vinculado
    INSERT INTO public.creative_batches (
        user_id, prompt, reference_image_url, count, status, total_jobs, parent_batch_id, idempotency_key
    )
    VALUES (
        v_old_batch.user_id, v_old_batch.prompt, v_old_batch.reference_image_url, 
        v_old_batch.count, 'pending', v_old_batch.total_jobs, p_batch_id, 
        'replay_' || gen_random_uuid()
    )
    RETURNING id INTO v_new_batch_id;

    -- Recriar jobs
    INSERT INTO public.creative_jobs (
        user_id, batch_id, draft_id, slot_index, prompt, variation, status, priority
    )
    SELECT 
        user_id, v_new_batch_id, draft_id, slot_index, prompt, variation, 'pending', 5
    FROM public.creative_jobs
    WHERE batch_id = p_batch_id;

    RETURN v_new_batch_id;
END;
$$;

-- 4. FUNÇÃO: Chaos Test Runner
CREATE OR REPLACE FUNCTION public.simulate_failure(p_mode TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    -- Registrar tentativa de caos
    INSERT INTO public.system_health_logs (module, stage, event_type, message)
    VALUES ('chaos-tester', 'manual', 'warning', 'Iniciando simulação de falha: ' || p_mode);

    IF p_mode = 'provider_down' THEN
        UPDATE public.ai_provider_health SET status = 'tripped', cooldown_until = now() + interval '1 hour';
    ELSIF p_mode = 'db_delay' THEN
        PERFORM pg_sleep(5); -- Apenas para esta conexão
    END IF;
END;
$$;

-- 5. TRIGGER: Cálculo de Confiança do Draft
CREATE OR REPLACE FUNCTION public.calculate_draft_confidence()
RETURNS TRIGGER AS $$
DECLARE
    v_fallback_count INTEGER;
    v_retry_count INTEGER;
    v_score FLOAT := 1.0;
BEGIN
    v_fallback_count := COALESCE(NEW.fallback_count, 0);
    v_retry_count := COALESCE(NEW.regen_count, 0);

    -- Penalizar fallbacks e retries
    v_score := v_score - (v_fallback_count * 0.2);
    v_score := v_score - (v_retry_count * 0.05);

    NEW.confidence_score := GREATEST(v_score, 0.1);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_draft_confidence ON public.creative_drafts;
CREATE TRIGGER trg_draft_confidence
BEFORE UPDATE OF fallback_count, regen_count ON public.creative_drafts
FOR EACH ROW
EXECUTE FUNCTION public.calculate_draft_confidence();

-- 6. Hardening Final: Search Paths
ALTER FUNCTION public.track_provider_error_v2(TEXT, TEXT) SET search_path = public;
ALTER FUNCTION public.move_job_to_dlq() SET search_path = public;
ALTER FUNCTION public.log_draft_event() SET search_path = public;
ALTER FUNCTION public.replay_draft_status(UUID) SET search_path = public;
