-- Agenda o cron job hourly que dispara o auto-pilot-tick
-- Idempotente: remove qualquer job anterior com o mesmo nome antes de criar.

DO $$
BEGIN
  -- Garante extensões (já estão instaladas, mas é defensivo)
  CREATE EXTENSION IF NOT EXISTS pg_cron;
  CREATE EXTENSION IF NOT EXISTS pg_net;

  -- Remove job antigo se existir (idempotência)
  PERFORM cron.unschedule('auto-pilot-tick-hourly')
  WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto-pilot-tick-hourly');

  -- Agenda novo job (a cada hora, no minuto 0)
  PERFORM cron.schedule(
    'auto-pilot-tick-hourly',
    '0 * * * *',
    $cron$
    SELECT net.http_post(
      url := 'https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app/api/public/hooks/auto-pilot-tick',
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := '{}'::jsonb
    ) AS request_id;
    $cron$
  );
END
$$;