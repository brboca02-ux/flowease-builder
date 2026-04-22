-- Tabela de tendências capturadas pelo "cérebro de inteligência" (Make.com)
CREATE TYPE public.trend_format AS ENUM ('feed', 'reels', 'story');

CREATE TABLE public.trend_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  summary text NOT NULL DEFAULT '',
  source_name text NOT NULL DEFAULT 'Outros',
  source_url text NOT NULL,
  url_hash text NOT NULL,
  dopamine_score smallint NOT NULL DEFAULT 50 CHECK (dopamine_score BETWEEN 0 AND 100),
  suggested_format public.trend_format NOT NULL DEFAULT 'feed',
  hook_idea text NOT NULL DEFAULT '',
  keywords text[] NOT NULL DEFAULT '{}',
  channel_focus text[] NOT NULL DEFAULT '{instagram}',
  consumed boolean NOT NULL DEFAULT false,
  consumed_post_id uuid,
  consumed_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '48 hours'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX trend_items_user_urlhash_idx
  ON public.trend_items (user_id, url_hash);

CREATE INDEX trend_items_user_score_idx
  ON public.trend_items (user_id, dopamine_score DESC, created_at DESC);

CREATE INDEX trend_items_expires_idx
  ON public.trend_items (expires_at);

ALTER TABLE public.trend_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own trend items"
  ON public.trend_items FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users update own trend items"
  ON public.trend_items FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users delete own trend items"
  ON public.trend_items FOR DELETE
  USING (auth.uid() = user_id);
-- Note: INSERT é feito pelo webhook usando service role, que bypassa RLS.

-- Trigger de updated_at (reusa função genérica existente)
CREATE TRIGGER trend_items_set_updated_at
  BEFORE UPDATE ON public.trend_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Realtime
ALTER TABLE public.trend_items REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.trend_items;