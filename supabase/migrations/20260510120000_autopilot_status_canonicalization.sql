-- =====================================================================
-- Bloco P0.1 — Canonização dos status do AutoPilot
-- =====================================================================
-- Contexto: a tabela autopilot_runs já possui um CHECK constraint que
-- aceita apenas ('running','success','failed','partial'). Porém havia
-- código (test-autopilot.ts) gravando 'completed' e 'error', o que
-- silenciosamente disparava erro 23514 (check_violation) em toda chamada
-- de teste manual — mascarado por handleSingleQuery + try/catch frouxos.
--
-- Esta migration:
--   1. Normaliza quaisquer linhas legadas com valores fora do enum canônico
--      (defensivo: caso o CHECK tenha sido afrouxado em qualquer ambiente).
--   2. Reforça o CHECK com DROP + ADD idempotente.
--   3. Adiciona coluna `warning` opcional para mensagens não-fatais
--      (ex: fallback local por rate limit) — hoje isso vive só em metadata.
--   4. Índice parcial para runs em execução (diagnóstico rápido de travados).
-- =====================================================================

-- 1) Normalização defensiva de valores legados
UPDATE public.autopilot_runs
   SET status = CASE
     WHEN status = 'completed' THEN 'success'
     WHEN status = 'error'     THEN 'failed'
     ELSE status
   END
 WHERE status IN ('completed', 'error');

-- 2) Reforço idempotente do CHECK constraint
ALTER TABLE public.autopilot_runs
  DROP CONSTRAINT IF EXISTS autopilot_runs_status_check;

ALTER TABLE public.autopilot_runs
  ADD CONSTRAINT autopilot_runs_status_check
  CHECK (status IN ('running', 'success', 'failed', 'partial'));

-- 3) Coluna opcional para warnings não-fatais (ex: fallback local)
ALTER TABLE public.autopilot_runs
  ADD COLUMN IF NOT EXISTS warning text;

COMMENT ON COLUMN public.autopilot_runs.warning IS
  'Mensagem não-fatal sobre o run (ex: IA em rate limit, fallback local usado). Status continua success/partial.';

-- 4) Índice parcial para diagnóstico de runs travados em "running"
--    por mais de 5 minutos sem completed_at (útil para o stop-loss).
CREATE INDEX IF NOT EXISTS idx_autopilot_runs_stuck
  ON public.autopilot_runs (created_at DESC)
  WHERE status = 'running' AND completed_at IS NULL;
