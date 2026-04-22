-- 1. Adiciona valor in_transit ao enum post_status (entre scheduled e sent_to_buffer)
ALTER TYPE public.post_status ADD VALUE IF NOT EXISTS 'in_transit' AFTER 'scheduled';

-- 2. Coluna para rastrear última tentativa de publicação (evita double-fire)
ALTER TABLE public.instagram_posts
  ADD COLUMN IF NOT EXISTS last_publish_attempt_at timestamptz;

-- 3. Índice para acelerar a busca de posts vencidos
CREATE INDEX IF NOT EXISTS idx_instagram_posts_due_publish
  ON public.instagram_posts (scheduled_at)
  WHERE status = 'scheduled';

-- 4. Função que reserva (claim) posts prontos para publicação de forma atômica
--    Usa SKIP LOCKED para impedir que duas execuções do cron peguem o mesmo post.
--    Retorna até `_limit` posts e os marca como in_transit.
CREATE OR REPLACE FUNCTION public.claim_due_posts(_limit integer DEFAULT 20)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  title text,
  caption text,
  media_url text,
  media_type text,
  hashtags text[],
  post_type post_type,
  scheduled_at timestamptz,
  timezone text,
  retry_count integer,
  source text,
  content_category text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  WITH due AS (
    SELECT p.id
    FROM public.instagram_posts p
    WHERE p.status = 'scheduled'
      AND p.scheduled_at IS NOT NULL
      AND p.scheduled_at <= now()
      AND (p.next_retry_at IS NULL OR p.next_retry_at <= now())
      AND p.pending_approval = false
    ORDER BY p.scheduled_at ASC
    LIMIT _limit
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.instagram_posts p
  SET status = 'in_transit',
      last_publish_attempt_at = now(),
      updated_at = now()
  FROM due
  WHERE p.id = due.id
  RETURNING
    p.id,
    p.user_id,
    p.title,
    p.caption,
    p.media_url,
    p.media_type,
    p.hashtags,
    p.post_type,
    p.scheduled_at,
    p.timezone,
    p.retry_count,
    p.source,
    p.content_category;
END;
$$;

-- 5. Permissão: somente service_role (backend) pode chamar
REVOKE ALL ON FUNCTION public.claim_due_posts(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_due_posts(integer) TO service_role;