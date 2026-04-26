-- Create scan_cache table
CREATE TABLE IF NOT EXISTS public.scan_cache (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain TEXT UNIQUE NOT NULL,
    last_scan_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    scan_base JSONB,
    scan_ai JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now() NOT NULL
);

-- Enable RLS
ALTER TABLE public.scan_cache ENABLE ROW LEVEL SECURITY;

-- Everyone can read the cache (it's public website info)
CREATE POLICY "Scan cache is viewable by everyone" 
ON public.scan_cache 
FOR SELECT 
USING (true);

-- Authenticated users can insert/update cache entries
CREATE POLICY "Authenticated users can manage scan cache" 
ON public.scan_cache 
FOR ALL 
USING (auth.role() = 'authenticated');

-- Trigger for updated_at
CREATE TRIGGER update_scan_cache_updated_at
BEFORE UPDATE ON public.scan_cache
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
