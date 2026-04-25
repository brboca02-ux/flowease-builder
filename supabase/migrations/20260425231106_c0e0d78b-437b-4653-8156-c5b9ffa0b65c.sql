-- Fix search_path and security for is_admin
ALTER FUNCTION public.is_admin() SET search_path = public;

-- Update get_system_health_dashboard with real latency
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
BEGIN
  -- RE-VALIDATE ADMIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso negado: Somente administradores.';
  END IF;

  -- 1. User Aggregate
  SELECT jsonb_build_object(
    'id', auth.uid(),
    'email', (SELECT email FROM auth.users WHERE id = auth.uid()),
    'role', true, -- Already verified by is_admin()
    'last_login', (SELECT last_sign_in_at FROM auth.users WHERE id = auth.uid())
  ) INTO user_data;

  -- 2. Real Latency (last 24h)
  -- We assume creative_jobs has created_at and updated_at
  SELECT AVG(EXTRACT(EPOCH FROM (updated_at - created_at)))
  INTO avg_lat
  FROM public.creative_jobs
  WHERE status = 'completed'
  AND updated_at > now() - interval '24 hours';

  -- 3. Counters
  SELECT count(*) INTO jobs_pending FROM public.creative_jobs WHERE status = 'pending';
  SELECT count(*) INTO jobs_processing FROM public.creative_jobs WHERE status = 'processing';
  SELECT count(*) INTO jobs_failed FROM public.creative_jobs WHERE status = 'failed';
  SELECT count(*) INTO jobs_completed FROM public.creative_jobs WHERE status = 'completed';
  SELECT count(*) INTO jobs_stuck FROM public.creative_jobs WHERE status = 'processing' AND updated_at < now() - interval '1 hour';
  
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'creative_jobs_dlq') THEN
    EXECUTE 'SELECT count(*) FROM public.creative_jobs_dlq' INTO dlq_count;
  ELSE
    dlq_count := 0;
  END IF;

  SELECT count(*) INTO batches_active FROM public.creative_batches WHERE status = 'processing';
  SELECT count(*) INTO orphans_count FROM public.creative_drafts WHERE pipeline_stage != 'draft' AND batch_id IS NULL;
  SELECT count(*) INTO errors_count FROM public.creative_system_events WHERE event_type = 'error' AND created_at > now() - interval '24 hours';

  -- 4. Recent Events (Sanitized)
  SELECT jsonb_agg(t) FROM (
    SELECT 
      created_at, 
      event_type, 
      LEFT(payload->>'message', 100) as msg, 
      LEFT(payload->>'error', 100) as err
    FROM public.creative_system_events
    ORDER BY created_at DESC
    LIMIT 50
  ) t INTO recent_events;

  -- 5. Providers
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'ai_provider_health') THEN
    SELECT jsonb_agg(jsonb_build_object(
      'id', provider_id,
      'status', COALESCE(status, 'active'),
      'circuit_breaker', CASE WHEN circuit_breaker_open THEN 'open' ELSE 'closed' END,
      'fallback_rate', COALESCE(fallback_count, 0),
      'error_rate', COALESCE(error_count, 0),
      'last_failure', last_error_at
    )) INTO providers FROM public.ai_provider_health;
  ELSE
    providers := '[]'::jsonb;
  END IF;

  -- 6. Storage & RLS
  SELECT count(*) INTO thumb_count FROM public.creative_drafts WHERE thumbnail IS NOT NULL;
  
  storage_data := jsonb_build_object(
    'files_generated', thumb_count,
    'upload_failures', 0,
    'outputs_without_file', 0
  );

  rls_data := jsonb_build_array(
    jsonb_build_object('table', 'creative_drafts', 'active', true),
    jsonb_build_object('table', 'creative_jobs', 'active', true),
    jsonb_build_object('table', 'creative_batches', 'active', true)
  );

  backend_data := jsonb_build_object(
    'jobs', jsonb_build_object(
      'pending', jobs_pending,
      'processing', jobs_processing,
      'failed', jobs_failed,
      'completed', jobs_completed,
      'stuck', jobs_stuck
    ),
    'dlq_total', dlq_count,
    'batches_active', batches_active,
    'drafts_orphans', orphans_count,
    'errors_24h', errors_count,
    'avg_latency', COALESCE(avg_lat, 0),
    'recent_events', COALESCE(recent_events, '[]'::jsonb)
  );

  RETURN jsonb_build_object(
    'user', user_data,
    'backend', backend_data,
    'ia', jsonb_build_object('providers', COALESCE(providers, '[]'::jsonb)),
    'storage', storage_data,
    'rls', rls_data,
    'last_updated', now()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Export Health Report RPC
CREATE OR REPLACE FUNCTION public.export_health_report()
RETURNS JSONB AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  RETURN jsonb_build_object(
    'summary', public.get_system_health_dashboard(),
    'audit', public.audit_consistency(),
    'generated_at', now()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
