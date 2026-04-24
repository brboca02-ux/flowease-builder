-- Bloco F: Performance — índices que ainda faltavam.

-- creative_job_logs: ordenação por created_at dentro de um job
CREATE INDEX IF NOT EXISTS idx_creative_job_logs_job_created
  ON public.creative_job_logs (job_id, created_at DESC);

-- creative_job_logs: filtros futuros por evento (ex.: error, item.done)
CREATE INDEX IF NOT EXISTS idx_creative_job_logs_event
  ON public.creative_job_logs (event);

-- creative_job_logs: busca dentro do payload jsonb (ex.: payload @> '{"slot_index": 3}')
CREATE INDEX IF NOT EXISTS idx_creative_job_logs_payload_gin
  ON public.creative_job_logs USING GIN (payload jsonb_path_ops);

-- creative_jobs: filtro por user + finished_at DESC (histórico ordenado)
CREATE INDEX IF NOT EXISTS idx_creative_jobs_user_finished
  ON public.creative_jobs (user_id, finished_at DESC NULLS LAST);

-- acelera_creatives: histórico legado consultado por status no mesmo user
CREATE INDEX IF NOT EXISTS idx_acelera_user_status_created
  ON public.acelera_creatives (user_id, status, created_at DESC);
