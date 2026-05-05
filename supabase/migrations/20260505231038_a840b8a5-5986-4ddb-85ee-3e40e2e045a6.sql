-- Add editorial_dna column to user_content_profile
ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS editorial_dna JSONB DEFAULT '{
  "dominant_objective": null,
  "avg_intensity": 2,
  "style_keywords": [],
  "top_hooks_patterns": [],
  "evolution_score": 0,
  "last_learned_at": null,
  "visual_preferences": {
    "preferred_materials": [],
    "lighting_style": null,
    "composition_priority": null
  },
  "vocabulary_expansion": []
}'::jsonb;

-- Comment for documentation
COMMENT ON COLUMN public.user_content_profile.editorial_dna IS 'Stores the learned editorial style and evolutionary DNA for Acelera IA generation.';
