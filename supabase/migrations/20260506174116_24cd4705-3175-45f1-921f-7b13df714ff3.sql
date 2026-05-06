-- Drop existing function to recreate it with new logic
DROP FUNCTION IF EXISTS public.claim_creative_jobs(UUID, INTEGER);

-- Recreate claim_creative_jobs to include stale jobs
CREATE OR REPLACE FUNCTION public.claim_creative_jobs(p_user_id UUID DEFAULT NULL, p_limit INTEGER DEFAULT 5)
RETURNS TABLE (job_id UUID) AS $$
BEGIN
  RETURN QUERY
  WITH target_jobs AS (
    SELECT id
    FROM public.creative_jobs
    WHERE (
        status = 'queued' 
        OR (status = 'processing' AND started_at < now() - interval '5 minutes')
      )
      AND (p_user_id IS NULL OR user_id = p_user_id)
      AND attempts < 3
    ORDER BY priority ASC, created_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.creative_jobs j
  SET status = 'processing',
      started_at = now(),
      attempts = j.attempts + 1,
      updated_at = now()
  FROM target_jobs
  WHERE j.id = target_jobs.id
  RETURNING j.id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update batch stats
CREATE OR REPLACE FUNCTION public.update_batch_stats()
RETURNS TRIGGER AS $$
BEGIN
  -- We use COALESCE and nested subqueries to ensure accuracy
  UPDATE public.creative_batches
  SET 
    completed_jobs = (SELECT count(*)::int FROM public.creative_jobs WHERE batch_id = COALESCE(NEW.batch_id, OLD.batch_id) AND status = 'completed'),
    failed_jobs = (SELECT count(*)::int FROM public.creative_jobs WHERE batch_id = COALESCE(NEW.batch_id, OLD.batch_id) AND status = 'failed'),
    updated_at = now()
  WHERE id = COALESCE(NEW.batch_id, OLD.batch_id);
  
  -- If all jobs are done, mark batch as completed
  UPDATE public.creative_batches
  SET 
    status = CASE 
      WHEN (completed_jobs + failed_jobs) >= total_jobs THEN 'completed'
      ELSE status
    END
  WHERE id = COALESCE(NEW.batch_id, OLD.batch_id);

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger for stats update
DROP TRIGGER IF EXISTS trigger_update_batch_stats ON public.creative_jobs;
CREATE TRIGGER trigger_update_batch_stats
AFTER UPDATE OF status OR INSERT OR DELETE ON public.creative_jobs
FOR EACH ROW
EXECUTE FUNCTION public.update_batch_stats();
