-- Add new columns to user_content_profile if they don't exist
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'service_groups') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN service_groups JSONB;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'diagnostic_queries') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN diagnostic_queries TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'trend_queries') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN trend_queries TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'template_topics') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN template_topics TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'cta_suggestions') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN cta_suggestions TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'last_trends_reset_at') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN last_trends_reset_at TIMESTAMP WITH TIME ZONE;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'preferred_sources') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN preferred_sources TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'custom_sources') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN custom_sources TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'market_focus') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN market_focus TEXT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'competitor_terms') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN competitor_terms TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'signature_phrases') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN signature_phrases TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'forbidden_topics') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN forbidden_topics TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'content_angles') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN content_angles TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'service_topics') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN service_topics TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'monitored_keywords') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN monitored_keywords TEXT[] DEFAULT '{}';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_content_profile' AND column_name = 'excluded_keywords') THEN
        ALTER TABLE public.user_content_profile ADD COLUMN excluded_keywords TEXT[] DEFAULT '{}';
    END IF;
END $$;