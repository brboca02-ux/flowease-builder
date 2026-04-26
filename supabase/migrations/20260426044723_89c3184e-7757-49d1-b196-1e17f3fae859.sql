-- Create the site scan cache table
CREATE TABLE IF NOT EXISTS public.site_scan_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    domain TEXT NOT NULL,
    scan_base JSONB DEFAULT '{}'::jsonb,
    scan_ai JSONB DEFAULT '{}'::jsonb,
    last_scan_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.site_scan_cache ENABLE ROW LEVEL SECURITY;

-- Create policies
CREATE POLICY "Users can manage their own site cache"
ON public.site_scan_cache
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Create index for performance
CREATE INDEX IF NOT EXISTS idx_site_scan_domain ON public.site_scan_cache(domain);
CREATE INDEX IF NOT EXISTS idx_site_scan_user_id ON public.site_scan_cache(user_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_site_scan_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_site_scan_cache_updated_at
BEFORE UPDATE ON public.site_scan_cache
FOR EACH ROW
EXECUTE FUNCTION update_site_scan_updated_at();