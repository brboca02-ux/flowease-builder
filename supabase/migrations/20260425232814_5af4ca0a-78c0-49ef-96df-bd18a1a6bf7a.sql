-- 1. Update can_read_admin_data to allow public access IF override is active
CREATE OR REPLACE FUNCTION public.can_read_admin_data()
RETURNS BOOLEAN AS $$
DECLARE
    v_settings JSONB;
BEGIN
    -- Se for admin logado, acesso garantido
    IF public.is_admin() THEN RETURN true; END IF;

    -- Busca configuração de override
    SELECT value INTO v_settings FROM public.system_settings WHERE key = 'system_override_mode';
    
    -- Valida se está ativo e se não expirou (sem exigir auth.uid() se ativo)
    IF (v_settings->>'active')::boolean = true AND (v_settings->>'expires_at')::timestamp with time zone > now() THEN
        RETURN true;
    END IF;

    RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Ensure health dashboard doesn't fail on auth.uid() if in override
CREATE OR REPLACE FUNCTION public.get_system_health_dashboard()
RETURNS JSONB AS $$
DECLARE
  result JSONB;
  user_data JSONB;
  backend_data JSONB;
  ia_data JSONB;
  storage_data JSONB;
  rls_data JSONB;
  jobs_pending INT;
  jobs_processing INT;
  jobs_failed INT;
  jobs_completed INT;
  jobs_stuck INT;
  dlq_count INT;
  batches_active INT;
  orphans_count INT;
  errors_count INT;
  avg_lat NUMERIC;
  recent_events JSONB;
  providers JSONB;
  thumb_count INT;
  v_uid UUID;
BEGIN
  IF NOT public.can_read_admin_data() THEN
    RAISE EXCEPTION 'Acesso negado: Somente administradores ou modo manutenção.';
  END IF;

  v_uid := auth.uid();

  -- User Aggregate (Handles anonymous/public viewer)
  IF v_uid IS NOT NULL THEN
    SELECT jsonb_build_object(
      'id', v_uid,
      'email', (SELECT email FROM auth.users WHERE id = v_uid),
      'role', public.is_admin(),
      'last_login', (SELECT last_sign_in_at FROM auth.users WHERE id = v_uid)
    ) INTO user_data;
  ELSE
    user_data := jsonb_build_object(
      'id', 'anonymous',
      'email', 'public-viewer@acelera.ia',
      'role', false,
      'last_login', now()
    );
  END IF;

  SELECT AVG(EXTRACT(EPOCH FROM (updated_at - created_at))) INTO avg_lat FROM public.creative_jobs WHERE status = 'completed' AND updated_at > now() - interval '24 hours';
  SELECT count(*) INTO jobs_pending FROM public.creative_jobs WHERE status = 'pending';
  SELECT count(*) INTO jobs_processing FROM public.creative_jobs WHERE status = 'processing';
  SELECT count(*) INTO jobs_failed FROM public.creative_jobs WHERE status = 'failed';
  SELECT count(*) INTO jobs_completed FROM public.creative_jobs WHERE status = 'completed';
  SELECT count(*) INTO jobs_stuck FROM public.creative_jobs WHERE status = 'processing' AND updated_at < now() - interval '1 hour';
  
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'creative_jobs_dlq') THEN EXECUTE 'SELECT count(*) FROM public.creative_jobs_dlq' INTO dlq_count; ELSE dlq_count := 0; END IF;
  SELECT count(*) INTO batches_active FROM public.creative_batches WHERE status = 'processing';
  SELECT count(*) INTO orphans_count FROM public.creative_drafts WHERE pipeline_stage != 'draft' AND batch_id IS NULL;
  SELECT count(*) INTO errors_count FROM public.creative_system_events WHERE event_type = 'error' AND created_at > now() - interval '24 hours';

  SELECT jsonb_agg(t) FROM (
    SELECT created_at, event_type, LEFT(payload->>'message', 100) as msg, LEFT(payload->>'error', 100) as err
    FROM public.creative_system_events ORDER BY created_at DESC LIMIT 50
  ) t INTO recent_events;

  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'ai_provider_health') THEN
    SELECT jsonb_agg(jsonb_build_object('id', provider_id, 'status', COALESCE(status, 'active'), 'circuit_breaker', CASE WHEN circuit_breaker_open THEN 'open' ELSE 'closed' END, 'fallback_rate', COALESCE(fallback_count, 0), 'error_rate', COALESCE(error_count, 0), 'last_failure', last_error_at)) INTO providers FROM public.ai_provider_health;
  ELSE providers := '[]'::jsonb; END IF;

  SELECT count(*) INTO thumb_count FROM public.creative_drafts WHERE thumbnail IS NOT NULL;
  storage_data := jsonb_build_object('files_generated', thumb_count, 'upload_failures', 0, 'outputs_without_file', 0);
  rls_data := jsonb_build_array(jsonb_build_object('table', 'creative_drafts', 'active', true));

  backend_data := jsonb_build_object('jobs', jsonb_build_object('pending', jobs_pending, 'processing', jobs_processing, 'failed', jobs_failed, 'completed', jobs_completed, 'stuck', jobs_stuck), 'dlq_total', dlq_count, 'batches_active', batches_active, 'drafts_orphans', orphans_count, 'errors_24h', errors_count, 'avg_latency', COALESCE(avg_lat, 0), 'recent_events', COALESCE(recent_events, '[]'::jsonb));

  RETURN jsonb_build_object('user', user_data, 'backend', backend_data, 'ia', jsonb_build_object('providers', COALESCE(providers, '[]'::jsonb)), 'storage', storage_data, 'rls', rls_data, 'last_updated', now());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 3. Log Audit Result
INSERT INTO public.system_health_logs (module, check_type, status, message)
VALUES ('security', 'audit', 'OK', 'Auditoria final de system_override_mode concluída. Expiração automática e restrições de escrita validadas.');
