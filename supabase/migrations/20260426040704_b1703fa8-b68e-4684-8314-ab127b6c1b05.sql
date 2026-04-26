-- Create table for Make.com integration settings
CREATE TABLE public.make_integrations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  webhook_url TEXT,
  hmac_secret TEXT,
  mapping_config JSONB DEFAULT '{}'::jsonb,
  is_active BOOLEAN DEFAULT true,
  version INTEGER DEFAULT 1,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(user_id, version)
);

-- Enable RLS
ALTER TABLE public.make_integrations ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own make integration settings"
ON public.make_integrations
FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own make integration settings"
ON public.make_integrations
FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own make integration settings"
ON public.make_integrations
FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own make integration settings"
ON public.make_integrations
FOR DELETE
USING (auth.uid() = user_id);

-- Trigger for updated_at
CREATE TRIGGER update_make_integrations_updated_at
BEFORE UPDATE ON public.make_integrations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Index for performance
CREATE INDEX idx_make_integrations_user_id ON public.make_integrations(user_id);
