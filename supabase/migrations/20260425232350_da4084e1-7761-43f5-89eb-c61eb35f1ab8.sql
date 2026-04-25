-- 1. Extend System Settings with Protection Flags
INSERT INTO public.system_settings (key, value) 
VALUES ('protection_mode', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.system_settings (key, value) 
VALUES ('stability_score', '100'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 2. Enhanced E2E with Auto-Reaction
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
  -- 1. Check current protection state
  SELECT (value->>0)::boolean INTO v_current_protection FROM public.system_settings WHERE key = 'protection_mode';

  -- Step 1: Draft Creation
  BEGIN
    v_step_start := clock_timestamp();
    INSERT INTO public.creative_drafts (title, pipeline_stage, metadata) 
    VALUES ('E2E Auto-Health - ' || v_test_id, 'draft', jsonb_build_object('health_test', true, 'mode', p_mode))
    RETURNING id INTO v_draft_id;
    v_report := v_report || jsonb_build_object('step', 'draft', 'status', 'OK', 'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start)));
  EXCEPTION WHEN OTHERS THEN
    v_status := 'FAILED'; v_failed_step := 'draft'; v_err := SQLERRM;
  END;

  -- Step 2: Batch Creation (if draft OK)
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

  -- Step 3: Job Creation (if batch OK)
  IF v_status = 'OK' THEN
    BEGIN
      v_step_start := clock_timestamp();
      -- Here we simulate a job that would fail if we wanted to test 429 logic
      INSERT INTO public.creative_jobs (batch_id, status, payload) 
      VALUES (v_batch_id, 'pending', jsonb_build_object('health_test', true, 'mode', p_mode, 'dry_run', true))
      RETURNING id INTO v_job_id;
      v_report := v_report || jsonb_build_object('step', 'job', 'status', 'OK', 'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start)));
    EXCEPTION WHEN OTHERS THEN
      v_status := 'FAILED'; v_failed_step := 'job'; v_err := SQLERRM;
    END;
  END IF;

  -- Record the run
  INSERT INTO public.e2e_test_runs (test_id, status, mode, total_time_ms, failed_step, error_message, steps_report)
  VALUES (v_test_id, v_status, p_mode, extract(milliseconds from (clock_timestamp() - v_start_time)), v_failed_step, v_err, v_report);

  -- 3. AUTO-REACTION LOGIC
  IF v_status = 'FAILED' THEN
    -- Check for 2 consecutive failures
    SELECT count(*) INTO v_consecutive_failures FROM (
      SELECT status FROM public.e2e_test_runs ORDER BY created_at DESC LIMIT 2
    ) t WHERE status = 'FAILED';

    IF v_consecutive_failures >= 2 AND NOT v_current_protection THEN
      -- ACTIVATE PROTECTION MODE
      UPDATE public.system_settings SET value = 'true'::jsonb, updated_at = now() WHERE key = 'protection_mode';
      INSERT INTO public.creative_system_events (event_type, payload)
      VALUES ('protection_mode_activated', jsonb_build_object('reason', 'Consecutive E2E failures', 'failed_step', v_failed_step, 'error', v_err));
    END IF;
  ELSE
    -- Check for 2 consecutive successes to recover
    SELECT count(*) INTO v_consecutive_successes FROM (
      SELECT status FROM public.e2e_test_runs ORDER BY created_at DESC LIMIT 2
    ) t WHERE status = 'OK';

    IF v_consecutive_successes >= 2 AND v_current_protection THEN
      -- AUTO-RECOVERY: DEACTIVATE PROTECTION
      UPDATE public.system_settings SET value = 'false'::jsonb, updated_at = now() WHERE key = 'protection_mode';
      INSERT INTO public.creative_system_events (event_type, payload)
      VALUES ('protection_mode_deactivated', jsonb_build_object('reason', 'System stabilized - Consecutive E2E successes'));
    END IF;
  END IF;

  RETURN jsonb_build_object('test_id', v_test_id, 'status', v_status, 'protection_active', v_status = 'FAILED' AND v_consecutive_failures >= 2);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4. Stability Metrics Enhancement
CREATE OR REPLACE FUNCTION public.get_e2e_stability_metrics()
RETURNS JSONB AS $$
DECLARE
  v_success_rate NUMERIC;
  v_avg_time NUMERIC;
  v_step_failures JSONB;
  v_protection_mode BOOLEAN;
  v_stability_score INT;
BEGIN
  IF NOT public.can_read_admin_data() THEN RAISE EXCEPTION 'Acesso negado'; END IF;

  SELECT (value->>0)::boolean INTO v_protection_mode FROM public.system_settings WHERE key = 'protection_mode';
  
  -- Calculate success rate last 24h
  SELECT COALESCE((count(*) FILTER (WHERE status = 'OK')::numeric / NULLIF(count(*), 0)::numeric * 100), 0) 
  INTO v_success_rate FROM public.e2e_test_runs WHERE created_at > now() - interval '24 hours';
  
  -- Stability score based on success rate and recent failures
  v_stability_score := v_success_rate::int;

  RETURN jsonb_build_object(
    'success_rate_24h', v_success_rate,
    'stability_score', v_stability_score,
    'protection_mode', v_protection_mode,
    'last_run', (SELECT jsonb_build_object('status', status, 'created_at', created_at, 'failed_step', failed_step) FROM public.e2e_test_runs ORDER BY created_at DESC LIMIT 1)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
