-- 1. Create a function to check if an execution is allowed under protection mode
CREATE OR REPLACE FUNCTION public.check_execution_allowed(p_batch_size INT DEFAULT 1)
RETURNS BOOLEAN AS $$
DECLARE
    v_protection_active BOOLEAN;
BEGIN
    SELECT (value->>0)::boolean INTO v_protection_active FROM public.system_settings WHERE key = 'protection_mode';
    
    -- If protection is active, only allow small/manual executions (size 1)
    IF v_protection_active AND p_batch_size > 1 THEN
        RETURN false;
    END IF;
    
    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Refactor disable_protection_mode with mandatory reasoning
CREATE OR REPLACE FUNCTION public.disable_protection_mode(p_reason TEXT)
RETURNS BOOLEAN AS $$
BEGIN
    IF NOT public.is_admin() THEN 
        RAISE EXCEPTION 'Acesso negado: Apenas administradores podem desativar o modo de proteção.';
    END IF;

    IF p_reason IS NULL OR length(trim(p_reason)) < 5 THEN
        RAISE EXCEPTION 'Motivo obrigatório: Forneça uma justificativa válida para desativar a proteção.';
    END IF;

    UPDATE public.system_settings SET value = 'false'::jsonb, updated_at = now() WHERE key = 'protection_mode';
    
    INSERT INTO public.creative_system_events (event_type, payload)
    VALUES ('protection_mode_manual_deactivation', jsonb_build_object(
        'reason', p_reason,
        'user_id', auth.uid(),
        'timestamp', now()
    ));

    INSERT INTO public.system_health_logs (module, check_type, status, message, user_id)
    VALUES ('protection', 'manual_rollback', 'OK', 'Proteção desativada manualmente: ' || p_reason, auth.uid());

    RETURN true;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 3. Enhance execute_e2e_health_test to be more granular in failure detection
CREATE OR REPLACE FUNCTION public.execute_e2e_health_test(p_mode TEXT DEFAULT 'dry_run')
RETURNS JSONB AS $$
DECLARE
  v_test_id UUID := gen_random_uuid();
  v_draft_id UUID;
  v_batch_id UUID;
  v_job_id UUID;
  v_report JSONB := '[]'::jsonb;
  v_start_time TIMESTAMP := clock_timestamp();
  v_step_start TIMESTAMP;
  v_status TEXT := 'OK';
  v_failed_step TEXT := NULL;
  v_err TEXT := NULL;
  v_consecutive_failures INT;
  v_consecutive_successes INT;
  v_current_protection BOOLEAN;
BEGIN
  -- SEGURANÇA: Somente Admin ou System
  IF NOT (public.is_admin() OR auth.uid() IS NULL) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  SELECT (value->>0)::boolean INTO v_current_protection FROM public.system_settings WHERE key = 'protection_mode';

  -- STEP: DRAFT (Tests Database Write)
  BEGIN
    v_step_start := clock_timestamp();
    INSERT INTO public.creative_drafts (title, pipeline_stage, metadata) 
    VALUES ('E2E Guard - ' || v_test_id, 'draft', jsonb_build_object('health_test', true, 'mode', p_mode))
    RETURNING id INTO v_draft_id;
    v_report := v_report || jsonb_build_object('step', 'draft', 'status', 'OK', 'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start)));
  EXCEPTION WHEN OTHERS THEN
    v_status := 'FAILED'; v_failed_step := 'draft'; v_err := SQLERRM;
  END;

  -- STEP: BATCH (Tests Relation Integrity)
  IF v_status = 'OK' THEN
    BEGIN
      v_step_start := clock_timestamp();
      INSERT INTO public.creative_batches (status, metadata) 
      VALUES ('processing', jsonb_build_object('health_test', true, 'mode', p_mode))
      RETURNING id INTO v_batch_id;
      UPDATE public.creative_drafts SET batch_id = v_batch_id, pipeline_stage = 'generating' WHERE id = v_draft_id;
      v_report := v_report || jsonb_build_object('step', 'batch', 'status', 'OK', 'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start)));
    EXCEPTION WHEN OTHERS THEN
      v_status := 'FAILED'; v_failed_step := 'batch'; v_err := SQLERRM;
    END;
  END IF;

  -- STEP: JOB (Tests Queue/Worker Ready)
  IF v_status = 'OK' THEN
    BEGIN
      v_step_start := clock_timestamp();
      INSERT INTO public.creative_jobs (batch_id, status, payload) 
      VALUES (v_batch_id, 'pending', jsonb_build_object('health_test', true, 'mode', p_mode, 'dry_run', true))
      RETURNING id INTO v_job_id;
      v_report := v_report || jsonb_build_object('step', 'job', 'status', 'OK', 'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start)));
    EXCEPTION WHEN OTHERS THEN
      v_status := 'FAILED'; v_failed_step := 'job'; v_err := SQLERRM;
    END;
  END IF;

  -- PERSIST RUN
  INSERT INTO public.e2e_test_runs (test_id, status, mode, total_time_ms, failed_step, error_message, steps_report)
  VALUES (v_test_id, v_status, p_mode, extract(milliseconds from (clock_timestamp() - v_start_time)), v_failed_step, v_err, v_report);

  -- AUTO-REACTION LOGIC
  IF v_status = 'FAILED' THEN
    SELECT count(*) INTO v_consecutive_failures FROM (SELECT status FROM public.e2e_test_runs ORDER BY created_at DESC LIMIT 2) t WHERE status = 'FAILED';
    IF v_consecutive_failures >= 2 AND NOT v_current_protection THEN
      UPDATE public.system_settings SET value = 'true'::jsonb, updated_at = now() WHERE key = 'protection_mode';
      INSERT INTO public.creative_system_events (event_type, payload) VALUES ('protection_mode_activated', jsonb_build_object('reason', 'E2E failures', 'step', v_failed_step));
    END IF;
  ELSE
    SELECT count(*) INTO v_consecutive_successes FROM (SELECT status FROM public.e2e_test_runs ORDER BY created_at DESC LIMIT 2) t WHERE status = 'OK';
    IF v_consecutive_successes >= 2 AND v_current_protection THEN
      UPDATE public.system_settings SET value = 'false'::jsonb, updated_at = now() WHERE key = 'protection_mode';
      INSERT INTO public.creative_system_events (event_type, payload) VALUES ('protection_mode_deactivated', jsonb_build_object('reason', 'E2E stabilization'));
    END IF;
  END IF;

  RETURN jsonb_build_object('test_id', v_test_id, 'status', v_status, 'protection', v_current_protection);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
