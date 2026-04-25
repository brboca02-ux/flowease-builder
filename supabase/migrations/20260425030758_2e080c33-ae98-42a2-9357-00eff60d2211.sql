-- Create function for updated_at if not exists
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create an enum for the review lifecycle if not exists
DO $$ BEGIN
    CREATE TYPE public.review_lifecycle AS ENUM ('gerado', 'em_revisao', 'pronto', 'aprovado', 'agendado', 'rejeitado');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- Create the table for items in Block 5 (Human Review)
CREATE TABLE IF NOT EXISTS public.human_review_items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_id TEXT, -- Original ID from drafts/posts
  title TEXT NOT NULL,
  copy TEXT NOT NULL,
  thumbnail TEXT,
  format TEXT NOT NULL DEFAULT 'Instagram Feed',
  category TEXT NOT NULL DEFAULT 'Geral',
  prompt TEXT,
  prompt_auto_generated BOOLEAN DEFAULT true,
  score INTEGER DEFAULT 0,
  score_tone TEXT DEFAULT 'low',
  cta TEXT,
  offer TEXT,
  creative_type TEXT,
  alerts TEXT[] DEFAULT '{}',
  suggestions TEXT[] DEFAULT '{}',
  lifecycle public.review_lifecycle NOT NULL DEFAULT 'gerado',
  regen_count INTEGER DEFAULT 0,
  copy_history TEXT[] DEFAULT '{}',
  variant_copy TEXT,
  selected_variant TEXT,
  scheduled_for TIMESTAMP WITH TIME ZONE,
  schedule_payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.human_review_items ENABLE ROW LEVEL SECURITY;

-- Create RLS Policies
DO $$ BEGIN
    CREATE POLICY "Users can view their own review items" 
    ON public.human_review_items FOR SELECT 
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE POLICY "Users can insert their own review items" 
    ON public.human_review_items FOR INSERT 
    WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE POLICY "Users can update their own review items" 
    ON public.human_review_items FOR UPDATE 
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE POLICY "Users can delete their own review items" 
    ON public.human_review_items FOR DELETE 
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- Trigger for updated_at
DROP TRIGGER IF EXISTS update_human_review_items_updated_at ON public.human_review_items;
CREATE TRIGGER update_human_review_items_updated_at
BEFORE UPDATE ON public.human_review_items
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Index for performance
CREATE INDEX IF NOT EXISTS idx_human_review_user ON public.human_review_items(user_id);
CREATE INDEX IF NOT EXISTS idx_human_review_lifecycle ON public.human_review_items(lifecycle);
