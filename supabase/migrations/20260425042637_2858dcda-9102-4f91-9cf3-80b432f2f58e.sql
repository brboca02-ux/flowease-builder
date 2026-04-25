-- Add raw_text column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'trend_items' AND column_name = 'raw_text') THEN
        ALTER TABLE public.trend_items ADD COLUMN raw_text TEXT;
    END IF;
END $$;

-- Add dores_selecionadas column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'trend_items' AND column_name = 'dores_selecionadas') THEN
        ALTER TABLE public.trend_items ADD COLUMN dores_selecionadas TEXT[];
    END IF;
END $$;

-- Add original_content column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'trend_items' AND column_name = 'original_content') THEN
        ALTER TABLE public.trend_items ADD COLUMN original_content TEXT;
    END IF;
END $$;