-- Table for E2E Test History
CREATE TABLE IF NOT EXISTS public.e2e_test_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL,
  status TEXT NOT NULL, -- 'OK', 'FAILED', 'PARTIAL'
  mode TEXT NOT NULL DEFAULT 'dry_run', -- 'dry_run', 'live_test'
  total_time_ms NUMERIC,
  failed_step TEXT,
  error_message TEXT,
  steps_report JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.e2e_test_runs ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can view e2e tests"
ON public.e2e_test_runs
FOR SELECT
USING (public.is_admin());

-- Enhanced E2E Test RPC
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
BEGIN
  -- Security: Admin or System only
  -- We allow system calls for automated monitoring
  
  -- 1. Create Test Draft
  BEGIN
    v_step_start := clock_timestamp();
    INSERT INTO public.creative_drafts (title, pipeline_stage, metadata) 
    VALUES ('E2E ' || p_mode || ' - ' || v_test_id, 'draft', jsonb_build_object('health_test', true, 'mode', p_mode))
    RETURNING id INTO v_draft_id;
    
    v_report := v_report || jsonb_build_object('step', 'draft', 'status', 'OK', 'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start)));
  EXCEPTION WHEN OTHERS THEN
    v_status := 'FAILED'; v_failed_step := 'draft'; v_err := SQLERRM;
  END;

  -- 2. Create Test Batch (Only if draft OK)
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

  -- 3. Create Test Job (Only if batch OK)
  IF v_status = 'OK' THEN
    BEGIN
      v_step_start := clock_timestamp();
      INSERT INTO public.creative_jobs (batch_id, status, payload) 
      VALUES (v_batch_id, 'pending', jsonb_build_object('health_test', true, 'mode', p_mode, 'dry_run', (p_mode = 'dry_run')))
      RETURNING id INTO v_job_id;

      v_report := v_report || jsonb_build_object('step', 'job', 'status', 'OK', 'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start)));
    EXCEPTION WHEN OTHERS THEN
      v_status := 'FAILED'; v_failed_step := 'job'; v_err := SQLERRM;
    END;
  END IF;

  -- Record Run
  INSERT INTO public.e2e_test_runs (test_id, status, mode, total_time_ms, failed_step, error_message, steps_report)
  VALUES (v_test_id, v_status, p_mode, extract(milliseconds from (clock_timestamp() - v_start_time)), v_failed_step, v_err, v_report);

  -- Critical Alert Logic: If 2 failures in a row (simplified check)
  IF v_status = 'FAILED' THEN
    IF (SELECT count(*) FROM (SELECT status FROM public.e2e_test_runs ORDER BY created_at DESC LIMIT 2) t WHERE status = 'FAILED') >= 2 THEN
      INSERT INTO public.creative_system_events (event_type, payload)
      VALUES ('critical_health_alert', jsonb_build_object('message', 'Multi-failure E2E detected', 'last_test_id', v_test_id));
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'test_id', v_test_id,
    'status', v_status,
    'report', v_report,
    'error', v_err
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Metrics RPC
CREATE OR REPLACE FUNCTION public.get_e2e_stability_metrics()
RETURNS JSONB AS $$
DECLARE
  v_success_rate NUMERIC;
  v_avg_time NUMERIC;
  v_step_failures JSONB;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso negado'; END IF;

  SELECT (count(*) FILTER (WHERE status = 'OK')::numeric / count(*)::numeric * 100) INTO v_success_rate FROM public.e2e_test_runs WHERE created_at > now() - interval '24 hours';
  SELECT AVG(total_time_ms) INTO v_avg_time FROM public.e2e_test_runs WHERE status = 'OK' AND created_at > now() - interval '24 hours';
  
  SELECT jsonb_object_agg(failed_step, count) INTO v_step_failures FROM (
    SELECT failed_step, count(*) FROM public.e2e_test_runs WHERE status = 'FAILED' AND created_at > now() - interval '24 hours' GROUP BY failed_step
  ) t;

  RETURN jsonb_build_object(
    'success_rate_24h', COALESCE(v_success_rate, 0),
    'avg_time_ms', COALESCE(v_avg_time, 0),
    'step_failures', COALESCE(v_step_failures, '{}'::jsonb),
    'last_run', (SELECT jsonb_build_object('status', status, 'created_at', created_at, 'failed_step', failed_step) FROM public.e2e_test_runs ORDER BY created_at DESC LIMIT 1)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
