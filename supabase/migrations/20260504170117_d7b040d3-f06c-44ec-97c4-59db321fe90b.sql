-- Add niche isolation columns to trend_items
ALTER TABLE public.trend_items ADD COLUMN IF NOT EXISTS niche_category TEXT;
ALTER TABLE public.trend_items ADD COLUMN IF NOT EXISTS niche_custom TEXT;

-- Create an index for performance
CREATE INDEX IF NOT EXISTS idx_trend_items_niche ON public.trend_items (niche_category, niche_custom);

-- Update existing items to 'marketing' as a safe default if they were general
UPDATE public.trend_items SET niche_category = 'marketing' WHERE niche_category IS NULL;

-- Enable RLS if not enabled (it should be)
ALTER TABLE public.trend_items ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view trend_items that match their niche or are global
-- Note: We assume global items have niche_category = 'geral' or null
-- Since we don't have auth.uid() readily available in a simple query here without a join, 
-- we will just ensure the columns exist and the frontend will filter.
-- However, for security, it's better to have a policy if they are user-specific.
-- Currently trend_items has a user_id column. 

-- If user_id is set, it's private. If null, it's global/niche-specific.
DROP POLICY IF EXISTS "Users can view relevant trends" ON public.trend_items;
CREATE POLICY "Users can view relevant trends" ON public.trend_items
FOR SELECT USING (
  user_id IS NULL OR user_id = auth.uid()
);
