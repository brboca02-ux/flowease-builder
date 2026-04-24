-- Bloco G: Cleanup de índices criados no Bloco F sem uso real comprovado.
--
-- Auditoria das queries reais sobre creative_job_logs:
--   - JobLogsViewer (src/components/acelera/JobLogsViewer.tsx via useCreativeJobLogs)
--     filtra apenas por (job_id) e ordena por created_at — já coberto pelo
--     idx_creative_job_logs_job (job_id, created_at DESC) criado na migration
--     original 20260423210838.
--   - Histórico (agenda.acelera-ia.historico) consulta creative_jobs, não logs.
--   - Hooks de servidor só fazem INSERT em creative_job_logs.
--
-- Conclusões:
--   1) idx_creative_job_logs_job_created é DUPLICADO de idx_creative_job_logs_job.
--   2) idx_creative_job_logs_event tem baixíssima cardinalidade (~6 valores) e
--      nenhuma query filtra por event isoladamente.
--   3) idx_creative_job_logs_payload_gin: nenhum operador jsonb (@>, ?, ?|)
--      é usado em código. GIN encarece todo INSERT no log sem benefício.
--
-- Mantemos idx_creative_jobs_user_finished — usado pelo histórico.

DROP INDEX IF EXISTS public.idx_creative_job_logs_job_created;
DROP INDEX IF EXISTS public.idx_creative_job_logs_event;
DROP INDEX IF EXISTS public.idx_creative_job_logs_payload_gin;
