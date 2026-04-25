CREATE OR REPLACE FUNCTION public.claim_creative_jobs(
  p_user_id UUID,
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (job_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH target_jobs AS (
    SELECT id
    FROM public.creative_jobs
    WHERE status IN ('pending', 'retry')
      AND (p_user_id IS NULL OR user_id = p_user_id)
      AND attempts < 3
    ORDER BY created_at ASC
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
$$;
