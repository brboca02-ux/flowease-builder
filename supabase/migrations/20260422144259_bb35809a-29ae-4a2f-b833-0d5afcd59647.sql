-- Função pública (RLS-safe) para checar status do cron auto-pilot.
-- Retorna apenas linhas relacionadas ao job 'auto-pilot-tick-hourly'.

CREATE OR REPLACE FUNCTION public.get_autopilot_cron_status()
RETURNS TABLE(jobname text, schedule text, active boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, cron
AS $$
  SELECT j.jobname::text, j.schedule::text, j.active
  FROM cron.job j
  WHERE j.jobname = 'auto-pilot-tick-hourly'
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_autopilot_cron_status() TO anon, authenticated, service_role;