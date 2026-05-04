-- Add new columns
ALTER TABLE public.user_content_profile 
ADD COLUMN niche_category TEXT,
ADD COLUMN niche_custom TEXT;

-- Migrate existing data
UPDATE public.user_content_profile
SET 
  niche_category = CASE 
    WHEN niche = 'Negócio Local' THEN 'Comércio Local'
    WHEN niche = 'Marketing e Presença Digital' THEN 'Marketing'
    WHEN niche = 'Geral/Serviços' THEN 'Serviços'
    ELSE 'Outro'
  END,
  niche_custom = CASE 
    WHEN niche NOT IN ('Negócio Local', 'Marketing e Presença Digital', 'Geral/Serviços') THEN niche
    ELSE NULL
  END;

-- For 'Outro', we keep the niche_category as 'Outro' and put the text in niche_custom.
-- If it was one of the mapped ones, niche_custom is null.

-- Update niche field itself to be consistent if needed, 
-- but we'll probably derive it in the app logic or via a trigger.
-- For now, let's just add the columns and we will update the app code.
