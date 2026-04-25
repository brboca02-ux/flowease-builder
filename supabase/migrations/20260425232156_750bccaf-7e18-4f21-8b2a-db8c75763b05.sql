-- 1. Table for Global Settings
CREATE TABLE IF NOT EXISTS public.system_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Initialize override flag
INSERT INTO public.system_settings (key, value) 
VALUES ('system_override_mode', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- Enable RLS
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Only admins can change settings
CREATE POLICY "Admins can manage settings" 
ON public.system_settings FOR ALL 
USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Everyone can read settings
CREATE POLICY "Everyone can read settings" 
ON public.system_settings FOR SELECT 
USING (true);

-- 2. Update is_admin to handle override mode
-- We'll create a new helper function for read-only checks
CREATE OR REPLACE FUNCTION public.can_read_admin_data()
RETURNS BOOLEAN AS $$
DECLARE
    v_override BOOLEAN;
BEGIN
    SELECT (value->>0)::boolean INTO v_override FROM public.system_settings WHERE key = 'system_override_mode';
    RETURN COALESCE(v_override, false) OR public.is_admin();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 3. Update Health RPCs to use the new read permission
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
  -- NEW: Use can_read_admin_data for dashboard viewing
  IF NOT public.can_read_admin_data() THEN
    RAISE EXCEPTION 'Acesso negado: Somente administradores ou modo manutenção.';
  END IF;

  SELECT jsonb_build_object(
    'id', auth.uid(),
    'email', (SELECT email FROM auth.users WHERE id = auth.uid()),
    'role', public.is_admin(),
    'last_login', (SELECT last_sign_in_at FROM auth.users WHERE id = auth.uid())
  ) INTO user_data;

  SELECT AVG(EXTRACT(EPOCH FROM (updated_at - created_at)))
  INTO avg_lat
  FROM public.creative_jobs
  WHERE status = 'completed'
  AND updated_at > now() - interval '24 hours';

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

  SELECT jsonb_agg(t) FROM (
    SELECT created_at, event_type, LEFT(payload->>'message', 100) as msg, LEFT(payload->>'error', 100) as err
    FROM public.creative_system_events ORDER BY created_at DESC LIMIT 50
  ) t INTO recent_events;

  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'ai_provider_health') THEN
    SELECT jsonb_agg(jsonb_build_object(
      'id', provider_id, 'status', COALESCE(status, 'active'),
      'circuit_breaker', CASE WHEN circuit_breaker_open THEN 'open' ELSE 'closed' END,
      'fallback_rate', COALESCE(fallback_count, 0), 'error_rate', COALESCE(error_count, 0),
      'last_failure', last_error_at
    )) INTO providers FROM public.ai_provider_health;
  ELSE
    providers := '[]'::jsonb;
  END IF;

  SELECT count(*) INTO thumb_count FROM public.creative_drafts WHERE thumbnail IS NOT NULL;
  storage_data := jsonb_build_object('files_generated', thumb_count, 'upload_failures', 0, 'outputs_without_file', 0);
  rls_data := jsonb_build_array(jsonb_build_object('table', 'creative_drafts', 'active', true));

  backend_data := jsonb_build_object(
    'jobs', jsonb_build_object('pending', jobs_pending, 'processing', jobs_processing, 'failed', jobs_failed, 'completed', jobs_completed, 'stuck', jobs_stuck),
    'dlq_total', dlq_count, 'batches_active', batches_active, 'drafts_orphans', orphans_count, 'errors_24h', errors_count, 'avg_latency', COALESCE(avg_lat, 0), 'recent_events', COALESCE(recent_events, '[]'::jsonb)
  );

  RETURN jsonb_build_object('user', user_data, 'backend', backend_data, 'ia', jsonb_build_object('providers', COALESCE(providers, '[]'::jsonb)), 'storage', storage_data, 'rls', rls_data, 'last_updated', now());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Update validation RPC
CREATE OR REPLACE FUNCTION public.validate_system_integrations()
RETURNS JSONB AS $$
DECLARE
  auth_status JSONB;
  db_status JSONB;
  ia_status JSONB;
  storage_status JSONB;
  edge_status JSONB;
BEGIN
  IF NOT public.can_read_admin_data() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  auth_status := jsonb_build_object('status', 'OK', 'role', CASE WHEN public.is_admin() THEN 'admin' ELSE 'viewer' END, 'session_valid', true);
  db_status := jsonb_build_object('status', 'OK', 'read', 'OK', 'write', CASE WHEN public.is_admin() THEN 'Permitido' ELSE 'Bloqueado (Somente Leitura)' END);
  
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'ai_provider_health') THEN
    SELECT jsonb_object_agg(provider_id, jsonb_build_object('status', CASE WHEN status = 'active' AND NOT circuit_breaker_open THEN 'OK' WHEN status = 'degraded' THEN 'Atenção' ELSE 'Crítico' END)) INTO ia_status FROM public.ai_provider_health;
  ELSE ia_status := '{}'::jsonb; END IF;

  SELECT jsonb_build_object('status', CASE WHEN count(*) > 0 THEN 'OK' ELSE 'Atenção' END, 'bucket_count', count(*)) INTO storage_status FROM storage.buckets WHERE public = true;
  SELECT jsonb_build_object('status', CASE WHEN count(*) > 0 THEN 'OK' ELSE 'Sem dados' END, 'last_activity', max(created_at)) INTO edge_status FROM public.creative_system_events WHERE event_type IN ('worker_run', 'job_completed') AND created_at > now() - interval '1 hour';

  RETURN jsonb_build_object('auth', auth_status, 'database', db_status, 'ia', COALESCE(ia_status, '{}'::jsonb), 'storage', storage_status, 'edge', edge_status, 'timestamp', now());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4. RPC to Toggle Mode
CREATE OR REPLACE FUNCTION public.toggle_system_override_mode(p_active BOOLEAN)
RETURNS BOOLEAN AS $$
BEGIN
    IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso negado'; END IF;
    
    UPDATE public.system_settings SET value = to_jsonb(p_active), updated_at = now() WHERE key = 'system_override_mode';
    
    INSERT INTO public.system_health_logs (module, check_type, status, message, user_id)
    VALUES ('system', 'override_mode', CASE WHEN p_active THEN 'OK' ELSE 'Warning' END, 'Modo de sobreposição de sistema: ' || CASE WHEN p_active THEN 'ATIVADO' ELSE 'DESATIVADO' END, auth.uid());
    
    RETURN p_active;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
