CREATE TABLE IF NOT EXISTS public.ai_media_cache (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  cache_key text NOT NULL,
  storage_path text NOT NULL,
  mime text NOT NULL DEFAULT 'image/png',
  format text NOT NULL DEFAULT '1:1',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, cache_key)
);

ALTER TABLE public.ai_media_cache ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ai_media_cache select own"
  ON public.ai_media_cache FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "ai_media_cache insert own"
  ON public.ai_media_cache FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "ai_media_cache delete own"
  ON public.ai_media_cache FOR DELETE
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS ai_media_cache_user_key_idx
  ON public.ai_media_cache (user_id, cache_key);

ALTER TABLE public.auto_pilot_config
  ADD COLUMN IF NOT EXISTS econ_text_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS econ_skip_image_cache boolean NOT NULL DEFAULT false;
