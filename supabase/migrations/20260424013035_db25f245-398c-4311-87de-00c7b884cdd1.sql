
-- =========================================================
-- BLOCO B: Integridade de Dados
-- =========================================================

-- 1) Endurecer RLS de autopilot_runs (remover USING/WITH CHECK = true)
DROP POLICY IF EXISTS "Service inserts autopilot runs" ON public.autopilot_runs;
DROP POLICY IF EXISTS "Service updates autopilot runs" ON public.autopilot_runs;

-- INSERTs e UPDATEs em autopilot_runs só pelo service_role (cron / hooks internos).
-- Usuários autenticados continuam podendo SELECT seus próprios runs (policy existente).
CREATE POLICY "Service role inserts autopilot runs"
  ON public.autopilot_runs
  FOR INSERT
  TO service_role
  WITH CHECK (true);

CREATE POLICY "Service role updates autopilot runs"
  ON public.autopilot_runs
  FOR UPDATE
  TO service_role
  USING (true)
  WITH CHECK (true);

-- 2) Triggers de updated_at (a função public.set_updated_at já existe)
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'creative_jobs',
    'creative_job_items',
    'creative_drafts',
    'instagram_posts',
    'post_series',
    'profiles',
    'auto_pilot_config',
    'user_content_profile',
    'hashtag_clusters',
    'hashtag_performance',
    'post_templates',
    'user_credentials',
    'trend_items',
    'workflows'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_set_updated_at ON public.%I', t);
    EXECUTE format(
      'CREATE TRIGGER trg_set_updated_at
        BEFORE UPDATE ON public.%I
        FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()',
      t
    );
  END LOOP;
END$$;

-- 3) Limpeza de drafts expirados (>24h em status 'ready' não consumidos)
CREATE OR REPLACE FUNCTION public.cleanup_expired_creative_drafts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _affected integer;
BEGIN
  UPDATE public.creative_drafts
     SET status = 'expired', updated_at = now()
   WHERE status = 'ready'
     AND updated_at < now() - interval '24 hours';
  GET DIAGNOSTICS _affected = ROW_COUNT;
  RETURN _affected;
END;
$$;

-- 4) Limpeza de jobs antigos (>30d em status terminal)
CREATE OR REPLACE FUNCTION public.cleanup_old_creative_jobs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _affected integer;
BEGIN
  DELETE FROM public.creative_jobs
   WHERE status IN ('completed','failed','cancelled','partial_success')
     AND finished_at IS NOT NULL
     AND finished_at < now() - interval '30 days';
  GET DIAGNOSTICS _affected = ROW_COUNT;
  RETURN _affected;
END;
$$;

-- 5) Índice parcial para acelerar a varredura de drafts ready vencendo
CREATE INDEX IF NOT EXISTS idx_creative_drafts_ready_updated
  ON public.creative_drafts (updated_at)
  WHERE status = 'ready';

-- 6) Cron jobs diários (idempotente)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'creative-drafts-expirer-daily') THEN
    PERFORM cron.unschedule('creative-drafts-expirer-daily');
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'creative-jobs-cleanup-daily') THEN
    PERFORM cron.unschedule('creative-jobs-cleanup-daily');
  END IF;
END$$;

SELECT cron.schedule(
  'creative-drafts-expirer-daily',
  '15 3 * * *',
  $$ SELECT public.cleanup_expired_creative_drafts(); $$
);

SELECT cron.schedule(
  'creative-jobs-cleanup-daily',
  '30 3 * * *',
  $$ SELECT public.cleanup_old_creative_jobs(); $$
);
