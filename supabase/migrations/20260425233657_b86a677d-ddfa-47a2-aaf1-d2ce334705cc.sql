-- Update layout definitions with more specific zone data
UPDATE public.creative_templates SET layout_definition = '{"zones": {"headline": {"y": 15, "x": 10, "w": 80, "size": 32}, "cta": {"y": 85, "x": 50, "center": true, "size": 18}}}' WHERE slug = 'feed-classic';
UPDATE public.creative_templates SET layout_definition = '{"zones": {"headline": {"y": 20, "x": 10, "w": 80, "size": 48}, "cta": {"y": 80, "x": 10, "w": 80, "size": 24}}}' WHERE slug = 'story-offer';
UPDATE public.creative_templates SET layout_definition = '{"zones": {"quote": {"y": 40, "x": 10, "w": 80}, "author": {"y": 65, "x": 10}}}' WHERE slug = 'social-proof';

-- Add new essential templates
INSERT INTO public.creative_templates (slug, name, description, format, layout_definition)
VALUES 
('presenter', 'Com Apresentador', 'Foco no personagem gerado pela IA com texto lateral.', '1:1', '{"zones": {"headline": {"y": 20, "x": 5, "w": 40}, "presenter_area": {"x": 50, "y": 0, "w": 50, "h": 100}}}'),
('direct-offer', 'Oferta Direta', 'Layout limpo com preço e botão de compra em destaque.', '1:1', '{"zones": {"price": {"y": 50, "x": 50}, "cta": {"y": 75}}}'),
('carousel', 'Carrossel', 'Template otimizado para posts com várias imagens.', '1:1', '{"zones": {"indicator": {"top": 5, "right": 5}}}')
ON CONFLICT (slug) DO NOTHING;
