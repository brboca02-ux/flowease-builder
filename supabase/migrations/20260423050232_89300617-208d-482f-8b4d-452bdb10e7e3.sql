-- ============= SÉRIES SEQUENCIAIS =============

CREATE TABLE public.post_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  total_days smallint NOT NULL DEFAULT 30 CHECK (total_days BETWEEN 1 AND 365),
  current_day smallint NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','archived')),
  emoji text NOT NULL DEFAULT '🔥',
  color text NOT NULL DEFAULT '#C9A227',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.post_series ENABLE ROW LEVEL SECURITY;

CREATE POLICY "series_select_own" ON public.post_series
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "series_insert_own" ON public.post_series
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "series_update_own" ON public.post_series
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "series_delete_own" ON public.post_series
  FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER trg_post_series_updated_at
  BEFORE UPDATE ON public.post_series
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX idx_post_series_user_status ON public.post_series(user_id, status);

-- ============= LIGAÇÃO COM POSTS =============

ALTER TABLE public.instagram_posts
  ADD COLUMN series_id uuid REFERENCES public.post_series(id) ON DELETE SET NULL,
  ADD COLUMN series_day smallint CHECK (series_day IS NULL OR series_day >= 1);

CREATE INDEX idx_instagram_posts_series ON public.instagram_posts(series_id, series_day);

-- ============= AUTO-INCREMENTO APÓS PUBLICAR =============

CREATE OR REPLACE FUNCTION public.bump_series_after_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.series_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- só dispara quando vira "posted" (não estava antes)
  IF NEW.status = 'posted' AND (OLD.status IS DISTINCT FROM 'posted') THEN
    UPDATE public.post_series s
    SET
      current_day = GREATEST(s.current_day, COALESCE(NEW.series_day, s.current_day + 1)),
      status = CASE
        WHEN GREATEST(s.current_day, COALESCE(NEW.series_day, s.current_day + 1)) >= s.total_days
          THEN 'completed'
        ELSE s.status
      END,
      updated_at = now()
    WHERE s.id = NEW.series_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_bump_series_on_publish
  AFTER UPDATE OF status ON public.instagram_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.bump_series_after_publish();