DROP TABLE IF EXISTS public.system_health_logs CASCADE;

CREATE TABLE public.system_health_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id),
  module TEXT NOT NULL,
  check_type TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.system_health_logs ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Admins can view health logs"
ON public.system_health_logs
FOR SELECT
USING (public.is_admin());

CREATE POLICY "System can insert logs"
ON public.system_health_logs
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);
