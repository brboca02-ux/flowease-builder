-- 1. auto_pilot_config (1 linha por user)
CREATE TABLE IF NOT EXISTS public.auto_pilot_config (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  generation_day smallint NOT NULL DEFAULT 0 CHECK (generation_day BETWEEN 0 AND 6),
  generation_hour smallint NOT NULL DEFAULT 20 CHECK (generation_hour BETWEEN 0 AND 23),
  posts_per_day smallint NOT NULL DEFAULT 3 CHECK (posts_per_day BETWEEN 1 AND 6),
  active_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5}',
  posting_times time[] NOT NULL DEFAULT '{08:00,12:00,18:00}',
  mix_educational smallint NOT NULL DEFAULT 40 CHECK (mix_educational BETWEEN 0 AND 100),
  mix_engagement smallint NOT NULL DEFAULT 30 CHECK (mix_engagement BETWEEN 0 AND 100),
  mix_inspirational smallint NOT NULL DEFAULT 20 CHECK (mix_inspirational BETWEEN 0 AND 100),
  mix_sales smallint NOT NULL DEFAULT 10 CHECK (mix_sales BETWEEN 0 AND 100),
  locked_categories text[] NOT NULL DEFAULT '{}',
  theme_anchor text,
  require_approval boolean NOT NULL DEFAULT true,
  last_generated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT mix_sums_100 CHECK (mix_educational + mix_engagement + mix_inspirational + mix_sales = 100)
);

ALTER TABLE public.auto_pilot_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own autopilot config"
  ON public.auto_pilot_config FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own autopilot config"
  ON public.auto_pilot_config FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own autopilot config"
  ON public.auto_pilot_config FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own autopilot config"
  ON public.auto_pilot_config FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER set_autopilot_config_updated_at
  BEFORE UPDATE ON public.auto_pilot_config
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Validation trigger: posting_times length must equal posts_per_day
CREATE OR REPLACE FUNCTION public.validate_autopilot_times()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF array_length(NEW.posting_times, 1) IS DISTINCT FROM NEW.posts_per_day THEN
    RAISE EXCEPTION 'posting_times length (%) must equal posts_per_day (%)',
      array_length(NEW.posting_times, 1), NEW.posts_per_day;
  END IF;
  IF array_length(NEW.locked_categories, 1) > 3 THEN
    RAISE EXCEPTION 'No máximo 3 categorias podem ser travadas (1 livre é necessária para rebalancear)';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER validate_autopilot_times_trigger
  BEFORE INSERT OR UPDATE ON public.auto_pilot_config
  FOR EACH ROW EXECUTE FUNCTION public.validate_autopilot_times();

-- Sync com profiles.auto_pilot_enabled
CREATE OR REPLACE FUNCTION public.sync_profile_autopilot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.profiles
    SET auto_pilot_enabled = NEW.enabled, updated_at = now()
    WHERE user_id = NEW.user_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sync_profile_autopilot_trigger
  AFTER INSERT OR UPDATE OF enabled ON public.auto_pilot_config
  FOR EACH ROW EXECUTE FUNCTION public.sync_profile_autopilot();

-- 2. instagram_posts: novas colunas
ALTER TABLE public.instagram_posts
  ADD COLUMN IF NOT EXISTS pending_approval boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual','auto_pilot','template','manual_ai')),
  ADD COLUMN IF NOT EXISTS content_category text
    CHECK (content_category IN ('educational','engagement','inspirational','sales')),
  ADD COLUMN IF NOT EXISTS generation_metadata jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS previous_caption text,
  ADD COLUMN IF NOT EXISTS external_post_url text;

-- 3. user_content_profile: paleta + Instagram-safe
ALTER TABLE public.user_content_profile
  ADD COLUMN IF NOT EXISTS site_url text,
  ADD COLUMN IF NOT EXISTS brand_palette jsonb,
  ADD COLUMN IF NOT EXISTS instagram_safe_palette jsonb,
  ADD COLUMN IF NOT EXISTS site_analyzed_at timestamptz;

-- 4. autopilot_runs (log de execução)
CREATE TABLE IF NOT EXISTS public.autopilot_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  triggered_by text NOT NULL CHECK (triggered_by IN ('cron','manual','lazy_check')),
  status text NOT NULL CHECK (status IN ('running','success','failed','partial')),
  posts_generated smallint NOT NULL DEFAULT 0,
  error_message text,
  duration_ms integer,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);

ALTER TABLE public.autopilot_runs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own autopilot runs"
  ON public.autopilot_runs FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Service inserts autopilot runs"
  ON public.autopilot_runs FOR INSERT WITH CHECK (true);
CREATE POLICY "Service updates autopilot runs"
  ON public.autopilot_runs FOR UPDATE USING (true);

CREATE INDEX IF NOT EXISTS idx_autopilot_runs_user_created
  ON public.autopilot_runs(user_id, created_at DESC);

-- 5. Índices
CREATE INDEX IF NOT EXISTS idx_posts_pending_approval
  ON public.instagram_posts(user_id, scheduled_at)
  WHERE pending_approval = true;

CREATE INDEX IF NOT EXISTS idx_posts_source_template
  ON public.instagram_posts(user_id, source)
  WHERE source = 'template';

-- 6. Realtime para fila de aprovação
ALTER PUBLICATION supabase_realtime ADD TABLE public.instagram_posts;