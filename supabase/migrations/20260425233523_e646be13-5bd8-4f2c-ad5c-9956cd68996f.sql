-- 1. Table for Creative Templates
CREATE TABLE IF NOT EXISTS public.creative_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    format TEXT NOT NULL DEFAULT '1:1', -- '1:1', '9:16'
    layout_definition JSONB NOT NULL, -- Fixed zones: headline, cta, image_area
    thumbnail_url TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 2. Table for Brand Configs
CREATE TABLE IF NOT EXISTS public.creative_brands (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) NOT NULL,
    name TEXT NOT NULL,
    logo_url TEXT,
    primary_color TEXT DEFAULT '#000000',
    secondary_color TEXT DEFAULT '#FFFFFF',
    font_family TEXT DEFAULT 'Inter',
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- 3. Update creative_drafts to support templates
ALTER TABLE public.creative_drafts 
ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES public.creative_templates(id),
ADD COLUMN IF NOT EXISTS brand_id UUID REFERENCES public.creative_brands(id),
ADD COLUMN IF NOT EXISTS render_config JSONB DEFAULT '{}'::jsonb; -- { headline: "...", cta: "..." }

-- 4. Update creative_job_items to support layered rendering
ALTER TABLE public.creative_job_items
ADD COLUMN IF NOT EXISTS template_id UUID REFERENCES public.creative_templates(id),
ADD COLUMN IF NOT EXISTS render_output TEXT; -- Path to the layered PNG in storage

-- Enable RLS
ALTER TABLE public.creative_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creative_brands ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Templates are viewable by everyone" ON public.creative_templates FOR SELECT USING (true);
CREATE POLICY "Users can manage own brand configs" ON public.creative_brands FOR ALL USING (auth.uid() = user_id);

-- Initial Templates Seed
INSERT INTO public.creative_templates (slug, name, description, format, layout_definition)
VALUES 
('feed-classic', 'Feed Clássico', 'Headline centralizada com CTA na base.', '1:1', '{"zones": {"headline": {"top": 10, "left": 10, "width": 80}, "cta": {"bottom": 10, "center": true}}}'),
('story-offer', 'Story Oferta', 'Anúncio vertical focado em conversão.', '9:16', '{"zones": {"headline": {"top": 20, "left": 5, "width": 90}, "cta": {"bottom": 15, "width": 80}}}'),
('social-proof', 'Prova Social', 'Layout com balão de depoimento e nota.', '1:1', '{"zones": {"quote": {"center": true}, "rating": {"bottom": 5}}}')
ON CONFLICT (slug) DO NOTHING;
