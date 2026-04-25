-- Add columns to trend_items to store deterministic scrape results
ALTER TABLE public.trend_items 
ADD COLUMN IF NOT EXISTS extracted_raw_html TEXT,
ADD COLUMN IF NOT EXISTS extracted_data_json JSONB;

-- Comment for documentation
COMMENT ON COLUMN public.trend_items.extracted_raw_html IS 'The raw HTML content fetched during deterministic scraping.';
COMMENT ON COLUMN public.trend_items.extracted_data_json IS 'The structured JSON data extracted using regex and heuristics (no AI).';