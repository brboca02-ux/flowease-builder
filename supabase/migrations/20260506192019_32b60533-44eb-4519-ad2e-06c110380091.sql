-- Desbloquear jobs em fallback das últimas 48h
UPDATE public.creative_jobs
SET 
  status = 'queued',
  provider = NULL,
  result_content = NULL,
  error_message = NULL,
  completed_at = NULL
WHERE (provider = 'deterministic-fallback' OR error_message ILIKE '%invalid model%')
  AND created_at > now() - interval '2 days';

-- Criar um log de auditoria da intervenção
INSERT INTO public.system_health_logs (module, check_type, status, message, metadata)
VALUES (
  'worker', 
  'recovery', 
  'success', 
  'Intervenção manual: Resete de jobs afetados por modelo Gemini 2.0 quebrado.',
  '{"action": "reset_fallback_jobs", "target_provider": "deterministic-fallback"}'
);