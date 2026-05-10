-- =====================================================================
-- Bloco P0.3 + P0.4 — Anti double-fire transacional + logs estruturados
-- =====================================================================
-- Contexto:
--   1. O tick atual lê auto_pilot_config, decide disparar, chama a edge e
--      DEPOIS faz UPDATE last_generated_at. Entre a leitura e o update
--      existe uma janela em que dois ticks (retry do pg_cron, instâncias
--      paralelas) podem disparar a mesma config 2x.
--   2. Catches silenciosos espalhados na edge function e nos hooks
--      impossibilitam auditar o que deu errado — o usuário vê apenas
--      "running" eterno ou nenhum alerta.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) Função autopilot_try_claim: reserva o slot de geração num único
--    UPDATE condicional. Retorna TRUE se reservou, FALSE se alguém já
--    reservou nas últimas 6h.
--
-- Uso:
--   SELECT public.autopilot_try_claim('<user_uuid>'::uuid);
--   -> true  = pode disparar
--   -> false = pular
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.autopilot_try_claim(uid uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated integer;
BEGIN
  UPDATE public.auto_pilot_config
     SET last_generated_at = now()
   WHERE user_id = uid
     AND enabled = true
     AND (
       last_generated_at IS NULL
       OR last_generated_at < now() - interval '6 hours'
     );

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated > 0;
END;
$$;

COMMENT ON FUNCTION public.autopilot_try_claim(uuid) IS
  'Reserva atomicamente o slot de geração do AutoPilot (cooldown 6h). Retorna true se reservou, false se já foi reservado. Previne double-fire entre ticks concorrentes do pg_cron.';

-- Permite que o service_role (cron/hooks) chame diretamente
GRANT EXECUTE ON FUNCTION public.autopilot_try_claim(uuid) TO service_role;

-- ---------------------------------------------------------------------
-- 2) Tabela autopilot_run_logs: logs estruturados do ciclo de vida da
--    run. Substitui os "} catch { /* ignore */ }" e torna auditável.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.autopilot_run_logs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id       uuid REFERENCES public.autopilot_runs(id) ON DELETE CASCADE,
  user_id      uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  level        text NOT NULL CHECK (level IN ('debug', 'info', 'warn', 'error')),
  scope        text NOT NULL,
  message      text NOT NULL,
  payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.autopilot_run_logs IS
  'Logs estruturados do ciclo de vida de cada run do AutoPilot. Substitui catches silenciosos.';
COMMENT ON COLUMN public.autopilot_run_logs.scope IS
  'Origem do log (ex: ai_call, run_update, slot_conflict, claim, post_insert).';
COMMENT ON COLUMN public.autopilot_run_logs.level IS
  'Severidade (debug/info/warn/error).';

CREATE INDEX IF NOT EXISTS idx_autopilot_run_logs_run
  ON public.autopilot_run_logs (run_id, created_at);

CREATE INDEX IF NOT EXISTS idx_autopilot_run_logs_user_level
  ON public.autopilot_run_logs (user_id, level, created_at DESC);

-- Índice para alertas de erros 24h no banner
CREATE INDEX IF NOT EXISTS idx_autopilot_run_logs_recent_errors
  ON public.autopilot_run_logs (created_at DESC)
  WHERE level = 'error';

-- ---------------------------------------------------------------------
-- 3) RLS: usuário só vê seus próprios logs, service_role escreve.
-- ---------------------------------------------------------------------
ALTER TABLE public.autopilot_run_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users select own autopilot logs" ON public.autopilot_run_logs;
CREATE POLICY "Users select own autopilot logs"
  ON public.autopilot_run_logs
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Service role inserts autopilot logs" ON public.autopilot_run_logs;
CREATE POLICY "Service role inserts autopilot logs"
  ON public.autopilot_run_logs
  FOR INSERT
  TO service_role
  WITH CHECK (true);

-- Admins veem tudo (consulta: public.is_admin())
DROP POLICY IF EXISTS "Admins select all autopilot logs" ON public.autopilot_run_logs;
CREATE POLICY "Admins select all autopilot logs"
  ON public.autopilot_run_logs
  FOR SELECT
  USING (public.is_admin());

-- ---------------------------------------------------------------------
-- 4) Helper opcional: função para registrar log via RPC (útil para
--    chamadas server-side sem precisar montar insert payload).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_autopilot_run(
  p_run_id  uuid,
  p_user_id uuid,
  p_level   text,
  p_scope   text,
  p_message text,
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id uuid;
BEGIN
  INSERT INTO public.autopilot_run_logs (run_id, user_id, level, scope, message, payload)
  VALUES (p_run_id, p_user_id, p_level, p_scope, p_message, COALESCE(p_payload, '{}'::jsonb))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.log_autopilot_run(uuid, uuid, text, text, text, jsonb) IS
  'Grava um log estruturado de run do AutoPilot. Usar em vez de catches silenciosos.';

GRANT EXECUTE ON FUNCTION public.log_autopilot_run(uuid, uuid, text, text, text, jsonb) TO service_role;
