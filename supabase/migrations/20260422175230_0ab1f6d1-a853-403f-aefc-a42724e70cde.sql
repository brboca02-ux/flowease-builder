-- Enable Supabase Realtime for the tables we want to keep in sync across the app

ALTER TABLE public.profiles               REPLICA IDENTITY FULL;
ALTER TABLE public.auto_pilot_config      REPLICA IDENTITY FULL;
ALTER TABLE public.user_content_profile   REPLICA IDENTITY FULL;
ALTER TABLE public.autopilot_runs         REPLICA IDENTITY FULL;
ALTER TABLE public.post_templates         REPLICA IDENTITY FULL;
ALTER TABLE public.hashtag_performance    REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;             EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.auto_pilot_config;    EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_content_profile; EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.autopilot_runs;       EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.post_templates;       EXCEPTION WHEN duplicate_object THEN NULL; END;
  BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.hashtag_performance;  EXCEPTION WHEN duplicate_object THEN NULL; END;
END $$;