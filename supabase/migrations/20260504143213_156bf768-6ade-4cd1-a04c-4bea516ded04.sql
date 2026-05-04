ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS monitored_keywords TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS excluded_keywords TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS preferred_sources TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS custom_sources TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS market_focus TEXT,
ADD COLUMN IF NOT EXISTS competitor_terms TEXT[] DEFAULT '{}',
ADD COLUMN IF NOT EXISTS last_trends_reset_at TIMESTAMP WITH TIME ZONE;

COMMENT ON COLUMN public.user_content_profile.monitored_keywords IS 'Keywords to actively monitor for trends and signals';
COMMENT ON COLUMN public.user_content_profile.excluded_keywords IS 'Keywords to explicitly block from trend analysis (prevents niche contamination)';
COMMENT ON COLUMN public.user_content_profile.preferred_sources IS 'List of prioritized sources for the capture engine (e.g. reddit, youtube)';
COMMENT ON COLUMN public.user_content_profile.custom_sources IS 'User-provided URLs or RSS feeds for monitoring';
COMMENT ON COLUMN public.user_content_profile.market_focus IS 'Geographic or market scale: local, regional, national';
COMMENT ON COLUMN public.user_content_profile.competitor_terms IS 'Terms or names related to competitors to watch';
COMMENT ON COLUMN public.user_content_profile.last_trends_reset_at IS 'Timestamp used to invalidate cached trends and trigger fresh capture';