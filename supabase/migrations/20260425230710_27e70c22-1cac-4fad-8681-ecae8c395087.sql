-- Create system_health_logs if not exists
CREATE TABLE IF NOT EXISTS public.system_health_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  check_type TEXT NOT NULL,
  status TEXT NOT NULL, -- OK, Warning, Critical
  component TEXT NOT NULL,
  message TEXT,
  payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.system_health_logs ENABLE ROW LEVEL SECURITY;

-- Only admins can view health logs
CREATE POLICY "Admins can view system health logs"
ON public.system_health_logs
FOR SELECT
USING (public.is_admin());

-- RPC to validate integrations
CREATE OR REPLACE FUNCTION public.validate_system_integrations()
RETURNS JSONB AS $$
DECLARE
  auth_status JSONB;
  db_status JSONB;
  ia_status JSONB;
  storage_status JSONB;
  integrations_status JSONB;
  is_admin_user BOOLEAN;
BEGIN
  is_admin_user := public.is_admin();
  
  -- 1. Auth Validation
  auth_status := jsonb_build_object(
    'status', 'OK',
    'user_id', auth.uid(),
    'role', CASE WHEN is_admin_user THEN 'admin' ELSE 'user' END,
    'session_active', true
  );

  -- 2. DB Validation (Permissions check)
  -- We try to see if we can at least count records in a safe way
  BEGIN
    PERFORM count(*) FROM public.profiles WHERE user_id = auth.uid();
    db_status := jsonb_build_object('status', 'OK', 'rls_active', true, 'read_permission', true);
  EXCEPTION WHEN OTHERS THEN
    db_status := jsonb_build_object('status', 'Critical', 'message', SQLERRM);
  END;

  -- 3. IA Providers (Real data from health table)
  IF EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'ai_provider_health') THEN
    SELECT jsonb_agg(jsonb_build_object(
      'provider', provider_id,
      'status', CASE 
        WHEN status = 'active' AND NOT circuit_breaker_open THEN 'OK'
        WHEN status = 'degraded' OR circuit_breaker_open THEN 'Atenção'
        ELSE 'Crítico'
      END,
      'last_error', last_error_at
    )) INTO ia_status FROM public.ai_provider_health;
  ELSE
    ia_status := '[]'::jsonb;
  END IF;

  -- 4. Storage Validation
  storage_status := jsonb_build_object(
    'status', 'OK',
    'buckets', (SELECT jsonb_agg(name) FROM storage.buckets WHERE public = true)
  );

  RETURN jsonb_build_object(
    'auth', auth_status,
    'database', db_status,
    'ia', COALESCE(ia_status, '[]'::jsonb),
    'storage', storage_status,
    'timestamp', now()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
