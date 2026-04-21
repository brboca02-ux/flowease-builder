-- ============================================================
-- ENUMS
-- ============================================================
CREATE TYPE public.post_status AS ENUM (
  'draft',
  'scheduled',
  'publishing',
  'sent_to_buffer',
  'awaiting_confirmation',
  'posted',
  'error',
  'unknown'
);

CREATE TYPE public.post_type AS ENUM ('feed', 'reels', 'story');

CREATE TYPE public.post_event_type AS ENUM (
  'created',
  'updated',
  'scheduled',
  'publish_attempt',
  'sent_to_buffer',
  'awaiting_confirmation',
  'posted',
  'error',
  'retry',
  'manual_retry',
  'reconciled',
  'duplicated'
);

-- ============================================================
-- updated_at helper
-- ============================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ============================================================
-- profiles (1:1 with auth.users)
-- ============================================================
CREATE TABLE public.profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  default_buffer_profile_id TEXT,
  buffer_connected BOOLEAN NOT NULL DEFAULT false,
  auto_pilot_enabled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = user_id);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- user_content_profile (1:1 with user, IA context)
-- ============================================================
CREATE TABLE public.user_content_profile (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  niche TEXT,
  voice_tone TEXT,
  target_audience TEXT,
  signature_phrases TEXT[] DEFAULT ARRAY[]::TEXT[],
  forbidden_topics TEXT[] DEFAULT ARRAY[]::TEXT[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.user_content_profile ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own content profile" ON public.user_content_profile
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own content profile" ON public.user_content_profile
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own content profile" ON public.user_content_profile
  FOR UPDATE USING (auth.uid() = user_id);

CREATE TRIGGER trg_user_content_profile_updated_at
  BEFORE UPDATE ON public.user_content_profile
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- instagram_posts
-- ============================================================
CREATE TABLE public.instagram_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT,
  caption TEXT NOT NULL DEFAULT '',
  media_url TEXT,
  media_type TEXT,
  hashtags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  post_type public.post_type NOT NULL DEFAULT 'feed',
  scheduled_at TIMESTAMPTZ,
  timezone TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
  status public.post_status NOT NULL DEFAULT 'draft',
  retry_count INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ,
  awaiting_since TIMESTAMPTZ,
  buffer_post_id TEXT,
  buffer_profile_id TEXT,
  service_update_id TEXT,
  error_message TEXT,
  posted_at TIMESTAMPTZ,
  published_confirmed_at TIMESTAMPTZ,
  quality_score INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.instagram_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own posts" ON public.instagram_posts
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own posts" ON public.instagram_posts
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own posts" ON public.instagram_posts
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own posts" ON public.instagram_posts
  FOR DELETE USING (auth.uid() = user_id);

CREATE INDEX idx_posts_user_scheduled ON public.instagram_posts(user_id, scheduled_at);
CREATE INDEX idx_posts_status_scheduled ON public.instagram_posts(status, scheduled_at)
  WHERE status IN ('scheduled', 'sent_to_buffer', 'awaiting_confirmation');
CREATE INDEX idx_posts_user_status ON public.instagram_posts(user_id, status);

CREATE TRIGGER trg_posts_updated_at
  BEFORE UPDATE ON public.instagram_posts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- post_events (audit log)
-- ============================================================
CREATE TABLE public.post_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.instagram_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type public.post_event_type NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.post_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own post events" ON public.post_events
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own post events" ON public.post_events
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_post_events_post_created ON public.post_events(post_id, created_at DESC);

-- ============================================================
-- hashtag_clusters
-- ============================================================
CREATE TABLE public.hashtag_clusters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cluster_name TEXT NOT NULL,
  hashtags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.hashtag_clusters ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own clusters select" ON public.hashtag_clusters
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users manage own clusters insert" ON public.hashtag_clusters
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users manage own clusters update" ON public.hashtag_clusters
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users manage own clusters delete" ON public.hashtag_clusters
  FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER trg_hashtag_clusters_updated_at
  BEFORE UPDATE ON public.hashtag_clusters
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- hashtag_performance
-- ============================================================
CREATE TABLE public.hashtag_performance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hashtag TEXT NOT NULL,
  used_count INT NOT NULL DEFAULT 0,
  last_used_at TIMESTAMPTZ,
  avg_post_score NUMERIC(5,2),
  last_post_status public.post_status,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, hashtag)
);

ALTER TABLE public.hashtag_performance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own hashtag perf" ON public.hashtag_performance
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own hashtag perf" ON public.hashtag_performance
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own hashtag perf" ON public.hashtag_performance
  FOR UPDATE USING (auth.uid() = user_id);

CREATE INDEX idx_hashtag_perf_user_last ON public.hashtag_performance(user_id, last_used_at DESC);

CREATE TRIGGER trg_hashtag_performance_updated_at
  BEFORE UPDATE ON public.hashtag_performance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- post_templates
-- ============================================================
CREATE TABLE public.post_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  caption_template TEXT NOT NULL DEFAULT '',
  hashtags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  post_type public.post_type NOT NULL DEFAULT 'feed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.post_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own templates" ON public.post_templates
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own templates" ON public.post_templates
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own templates" ON public.post_templates
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own templates" ON public.post_templates
  FOR DELETE USING (auth.uid() = user_id);

CREATE TRIGGER trg_post_templates_updated_at
  BEFORE UPDATE ON public.post_templates
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================
-- system_metrics (aggregated hourly)
-- ============================================================
CREATE TABLE public.system_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hour TIMESTAMPTZ NOT NULL,
  total_attempts INT NOT NULL DEFAULT 0,
  total_success INT NOT NULL DEFAULT 0,
  total_error INT NOT NULL DEFAULT 0,
  total_unknown INT NOT NULL DEFAULT 0,
  avg_latency_ms INT,
  top_error_codes JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, hour)
);

ALTER TABLE public.system_metrics ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own metrics" ON public.system_metrics
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own metrics" ON public.system_metrics
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own metrics" ON public.system_metrics
  FOR UPDATE USING (auth.uid() = user_id);

CREATE INDEX idx_metrics_user_hour ON public.system_metrics(user_id, hour DESC);

-- ============================================================
-- ai_usage_log (soft rate-limit)
-- ============================================================
CREATE TABLE public.ai_usage_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  function_name TEXT NOT NULL,
  called_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_usage_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own ai usage" ON public.ai_usage_log
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own ai usage" ON public.ai_usage_log
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE INDEX idx_ai_usage_user_called ON public.ai_usage_log(user_id, called_at DESC);

-- ============================================================
-- handle_new_user trigger: bootstrap profile rows
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (user_id, display_name)
    VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'display_name', split_part(NEW.email, '@', 1)))
    ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.user_content_profile (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- Storage bucket: post-media (public read)
-- ============================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('post-media', 'post-media', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Post media public read" ON storage.objects
  FOR SELECT USING (bucket_id = 'post-media');

CREATE POLICY "Users upload own post media" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'post-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users update own post media" ON storage.objects
  FOR UPDATE USING (
    bucket_id = 'post-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users delete own post media" ON storage.objects
  FOR DELETE USING (
    bucket_id = 'post-media'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );