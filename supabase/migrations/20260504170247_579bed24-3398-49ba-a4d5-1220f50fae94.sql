-- Make user_id nullable
ALTER TABLE public.trend_items ALTER COLUMN user_id DROP NOT NULL;

-- Make url_hash nullable
ALTER TABLE public.trend_items ALTER COLUMN url_hash DROP NOT NULL;
