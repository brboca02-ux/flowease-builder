-- Table to store bootstrap diagnostic logs
CREATE TABLE IF NOT EXISTS public.bootstrap_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  stage TEXT NOT NULL,
  attempt INTEGER NOT NULL,
  error_message TEXT,
  error_details JSONB,
  origin TEXT,
  trace_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.bootstrap_logs ENABLE ROW LEVEL SECURITY;

-- Policies for bootstrap_logs
CREATE POLICY "Users can view their own bootstrap logs" 
ON public.bootstrap_logs FOR SELECT 
TO authenticated 
USING (auth.uid() = user_id);

CREATE POLICY "System/User can insert own logs" 
ON public.bootstrap_logs FOR INSERT 
TO authenticated 
WITH CHECK (auth.uid() = user_id);

-- Add index for diagnostic queries
CREATE INDEX IF NOT EXISTS idx_bootstrap_logs_user_id ON public.bootstrap_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_bootstrap_logs_created_at ON public.bootstrap_logs(created_at);
