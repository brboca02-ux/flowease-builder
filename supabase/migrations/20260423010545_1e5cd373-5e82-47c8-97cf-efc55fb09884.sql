-- 1) Função pública para o frontend ler o status do cron sem permissão no schema cron
CREATE OR REPLACE FUNCTION public.get_heartbeat_cron_status()
RETURNS TABLE(jobname text, schedule text, active boolean, last_run timestamptz, last_status text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'cron'
AS $$
  SELECT
    j.jobname::text,
    j.schedule::text,
    j.active,
    (SELECT MAX(start_time) FROM cron.job_run_details d WHERE d.jobid = j.jobid) AS last_run,
    (SELECT status FROM cron.job_run_details d WHERE d.jobid = j.jobid ORDER BY start_time DESC LIMIT 1) AS last_status
  FROM cron.job j
  WHERE j.jobname = 'webhook-heartbeat-daily'
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_heartbeat_cron_status() TO authenticated, anon;

-- 2) Garante que pg_cron e pg_net existem
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- 3) Remove versão antiga (se existir) e re-agenda — idempotente
DO $$
BEGIN
  PERFORM cron.unschedule('webhook-heartbeat-daily');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 4) Agenda batimento diário às 08:00 UTC (≈05:00 BRT)
SELECT cron.schedule(
  'webhook-heartbeat-daily',
  '0 8 * * *',
  $cron$
  SELECT net.http_post(
    url := 'https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app/api/public/hooks/make-heartbeat',
    headers := '{"Content-Type": "application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  ) AS request_id;
  $cron$
);