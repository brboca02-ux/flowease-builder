-- Add missing columns to creative_jobs for batch processing
ALTER TABLE public.creative_jobs
  ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.creative_batches(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS prompt text,
  ADD COLUMN IF NOT EXISTS result_content jsonb;

-- Make legacy NOT NULL columns nullable / defaulted so batch inserts work
ALTER TABLE public.creative_jobs
  ALTER COLUMN idempotency_key DROP NOT NULL,
  ALTER COLUMN total DROP NOT NULL;

ALTER TABLE public.creative_jobs
  ALTER COLUMN total SET DEFAULT 1;

-- Index for batch lookups
CREATE INDEX IF NOT EXISTS idx_creative_jobs_batch_id
  ON public.creative_jobs(batch_id) WHERE batch_id IS NOT NULL;