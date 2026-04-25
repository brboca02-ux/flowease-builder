-- 1. Habilitar RLS em tabelas novas
ALTER TABLE public.creative_jobs_dlq ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creative_system_events ENABLE ROW LEVEL SECURITY;

-- 2. Criar políticas seguras
CREATE POLICY "Users can view their own dlq jobs" ON public.creative_jobs_dlq FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own system events" ON public.creative_system_events FOR SELECT USING (auth.uid() = user_id OR user_id IS NULL);

-- 3. Fix search paths e segurança
ALTER FUNCTION public.track_provider_error_v2(TEXT, TEXT) SET search_path = public;
ALTER FUNCTION public.move_job_to_dlq() SET search_path = public;
ALTER FUNCTION public.log_draft_event() SET search_path = public;

-- 4. Função de Replay (Exemplo leve de replay de estado via eventos)
CREATE OR REPLACE FUNCTION public.replay_draft_status(p_draft_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_last_status TEXT;
BEGIN
    SELECT (payload->>'to') INTO v_last_status
    FROM public.creative_system_events
    WHERE aggregate_id = p_draft_id
      AND event_type = 'draft_stage_changed'
    ORDER BY created_at DESC
    LIMIT 1;
    
    RETURN v_last_status;
END;
$$;
