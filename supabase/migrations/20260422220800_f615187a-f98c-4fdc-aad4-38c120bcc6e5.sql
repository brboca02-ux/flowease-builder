-- Índice para resolver webhook do usuário rapidamente
CREATE INDEX IF NOT EXISTS idx_user_credentials_lookup
  ON public.user_credentials (user_id, provider, is_valid);

-- Colunas de heartbeat para monitorar saúde do webhook
ALTER TABLE public.user_credentials
  ADD COLUMN IF NOT EXISTS last_heartbeat_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_heartbeat_status text
    CHECK (last_heartbeat_status IN ('ok', 'failed', 'pending'));

-- RPC para agregar métrica de publicação por hora (idempotente)
CREATE OR REPLACE FUNCTION public.record_publish_metric(
  _user_id uuid,
  _success boolean,
  _error_code text DEFAULT NULL,
  _latency_ms integer DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _hour timestamptz := date_trunc('hour', now());
  _existing_id uuid;
  _existing_codes jsonb;
  _new_codes jsonb;
BEGIN
  SELECT id, top_error_codes INTO _existing_id, _existing_codes
  FROM public.system_metrics
  WHERE user_id = _user_id AND hour = _hour
  LIMIT 1;

  IF _existing_id IS NULL THEN
    INSERT INTO public.system_metrics (
      user_id, hour, total_attempts, total_success, total_error,
      top_error_codes, avg_latency_ms
    )
    VALUES (
      _user_id, _hour, 1,
      CASE WHEN _success THEN 1 ELSE 0 END,
      CASE WHEN _success THEN 0 ELSE 1 END,
      CASE WHEN _error_code IS NOT NULL
        THEN jsonb_build_object(_error_code, 1)
        ELSE '{}'::jsonb END,
      _latency_ms
    );
  ELSE
    _new_codes := COALESCE(_existing_codes, '{}'::jsonb);
    IF _error_code IS NOT NULL THEN
      _new_codes := jsonb_set(
        _new_codes,
        ARRAY[_error_code],
        to_jsonb(COALESCE((_new_codes ->> _error_code)::int, 0) + 1)
      );
    END IF;

    UPDATE public.system_metrics
    SET total_attempts = total_attempts + 1,
        total_success = total_success + CASE WHEN _success THEN 1 ELSE 0 END,
        total_error = total_error + CASE WHEN _success THEN 0 ELSE 1 END,
        top_error_codes = _new_codes,
        avg_latency_ms = CASE
          WHEN _latency_ms IS NULL THEN avg_latency_ms
          WHEN avg_latency_ms IS NULL THEN _latency_ms
          ELSE ((avg_latency_ms * total_attempts) + _latency_ms) / (total_attempts + 1)
        END
    WHERE id = _existing_id;
  END IF;
END;
$$;