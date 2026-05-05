
-- CTA performance tracking (heuristic + manual feedback hybrid)
CREATE TABLE IF NOT EXISTS public.cta_performance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cta_text text NOT NULL,
  objective text,
  used_count integer NOT NULL DEFAULT 0,
  thumbs_up integer NOT NULL DEFAULT 0,
  thumbs_down integer NOT NULL DEFAULT 0,
  avg_post_score numeric(5,2),
  last_used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, cta_text)
);

CREATE INDEX IF NOT EXISTS idx_cta_perf_user_last ON public.cta_performance (user_id, last_used_at DESC);

ALTER TABLE public.cta_performance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own cta perf" ON public.cta_performance FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own cta perf" ON public.cta_performance FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own cta perf" ON public.cta_performance FOR UPDATE USING (auth.uid() = user_id);

CREATE TRIGGER trg_cta_performance_updated_at BEFORE UPDATE ON public.cta_performance
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Per-draft variation feedback / AB outcome
CREATE TABLE IF NOT EXISTS public.draft_variation_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  draft_id text NOT NULL,
  suggestion_type text NOT NULL,
  variant_label text NOT NULL,
  variant_content text NOT NULL,
  chosen boolean NOT NULL DEFAULT false,
  thumbs smallint,
  impact_score numeric(5,2),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_draft_variation_user_draft ON public.draft_variation_feedback (user_id, draft_id);

ALTER TABLE public.draft_variation_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own variation fb" ON public.draft_variation_feedback FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own variation fb" ON public.draft_variation_feedback FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own variation fb" ON public.draft_variation_feedback FOR UPDATE USING (auth.uid() = user_id);
