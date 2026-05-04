-- Check if columns exist before adding
DO $$ 
BEGIN 
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'trend_automation_alerts' AND column_name = 'is_resolved') THEN
    ALTER TABLE public.trend_automation_alerts ADD COLUMN is_resolved BOOLEAN DEFAULT FALSE;
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'trend_automation_alerts' AND column_name = 'resolved_at') THEN
    ALTER TABLE public.trend_automation_alerts ADD COLUMN resolved_at TIMESTAMP WITH TIME ZONE;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'trend_automation_alerts' AND column_name = 'user_id') THEN
    ALTER TABLE public.trend_automation_alerts ADD COLUMN user_id UUID REFERENCES auth.users(id);
  END IF;
END $$;
