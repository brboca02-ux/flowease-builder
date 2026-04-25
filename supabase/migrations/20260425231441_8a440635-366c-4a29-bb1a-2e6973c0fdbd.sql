-- RPC for E2E System Test
CREATE OR REPLACE FUNCTION public.execute_e2e_health_test()
RETURNS JSONB AS $$
DECLARE
  v_test_id UUID := gen_random_uuid();
  v_draft_id UUID;
  v_batch_id UUID;
  v_job_id UUID;
  v_report JSONB := '[]'::jsonb;
  v_start_time TIMESTAMP := clock_timestamp();
  v_step_start TIMESTAMP;
BEGIN
  -- Security: Admin only
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso negado: Apenas administradores.';
  END IF;

  -- 1. Create Test Draft
  v_step_start := clock_timestamp();
  INSERT INTO public.creative_drafts (
    title, 
    pipeline_stage, 
    metadata
  ) VALUES (
    'Health Check E2E Test - ' || v_test_id, 
    'draft', 
    jsonb_build_object('health_test', true, 'test_id', v_test_id)
  ) RETURNING id INTO v_draft_id;
  
  v_report := v_report || jsonb_build_object(
    'step', 'Draft Creation',
    'status', 'OK',
    'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start))
  );

  -- 2. Create Test Batch
  v_step_start := clock_timestamp();
  INSERT INTO public.creative_batches (
    status,
    metadata
  ) VALUES (
    'processing',
    jsonb_build_object('health_test', true, 'test_id', v_test_id)
  ) RETURNING id INTO v_batch_id;

  UPDATE public.creative_drafts 
  SET batch_id = v_batch_id, pipeline_stage = 'generating' 
  WHERE id = v_draft_id;

  v_report := v_report || jsonb_build_object(
    'step', 'Batch Creation',
    'status', 'OK',
    'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start))
  );

  -- 3. Create Test Job
  v_step_start := clock_timestamp();
  INSERT INTO public.creative_jobs (
    batch_id,
    status,
    payload
  ) VALUES (
    v_batch_id,
    'pending',
    jsonb_build_object('health_test', true, 'test_id', v_test_id, 'dry_run', true)
  ) RETURNING id INTO v_job_id;

  v_report := v_report || jsonb_build_object(
    'step', 'Job Creation',
    'status', 'OK',
    'time_ms', extract(milliseconds from (clock_timestamp() - v_step_start))
  );

  -- 4. Log the E2E test initiation
  INSERT INTO public.creative_system_events (
    event_type,
    payload,
    aggregate_id
  ) VALUES (
    'health_test_e2e',
    jsonb_build_object('test_id', v_test_id, 'steps', v_report),
    v_test_id
  );

  -- 5. Final Report
  RETURN jsonb_build_object(
    'test_id', v_test_id,
    'overall_status', 'OK',
    'total_time_ms', extract(milliseconds from (clock_timestamp() - v_start_time)),
    'steps', v_report,
    'message', 'Teste E2E iniciado com sucesso. O worker processará o job em dry_run.'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
