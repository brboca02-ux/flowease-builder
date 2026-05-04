-- 1. Atualizar calculate_profile_metrics para remover duplicidade de voice_tone
CREATE OR REPLACE FUNCTION public.calculate_profile_metrics(profile_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
 DECLARE
     -- Sincronizado com src/lib/profile-utils.ts
     -- Removido 'voice_tone' para evitar conflito com 'communication_tone'
     -- Removido 'short_description' e 'site_url' da criticidade extrema se necessário, 
     -- mas mantendo os que o usuário pediu para blindar.
     critical_fields TEXT[] := ARRAY[
        'company_name', 
        'niche', 
        'core_offer', 
        'primary_cta', 
        'communication_tone', 
        'services_list', 
        'monitored_keywords'
     ];
     other_fields TEXT[] := ARRAY['target_audience', 'signature_phrases', 'main_goal', 'brand_palette', 'short_description', 'site_url'];
     confirmed_fields TEXT[];
     score FLOAT := 0;
     pending_fields TEXT[] := ARRAY[]::TEXT[];
     field_name TEXT;
     field_val JSONB;
     is_filled BOOLEAN;
     is_confirmed BOOLEAN;
     is_adapted BOOLEAN := true;
 BEGIN
     -- Extrai campos confirmados do JSONB
     SELECT ARRAY_AGG(x) INTO confirmed_fields FROM jsonb_array_elements_text(COALESCE(profile_data->'confirmed_fields', '[]'::jsonb)) x;
     IF confirmed_fields IS NULL THEN confirmed_fields := ARRAY[]::TEXT[]; END IF;

     -- Avalia campos críticos (Total 70 pontos: 10 cada para os 7 campos)
     FOREACH field_name IN ARRAY critical_fields LOOP
         field_val := profile_data->field_name;
         
         -- Verifica se o campo está preenchido
         IF field_val IS NULL OR field_val = 'null'::jsonb THEN
             is_filled := false;
         ELSIF jsonb_typeof(field_val) = 'array' THEN
             -- monitored_keywords e services_list podem ser vazios mas devem ser confirmados
             is_filled := true; 
         ELSIF jsonb_typeof(field_val) = 'string' THEN
             is_filled := length(trim(field_val->>0)) > 0;
         ELSE
             is_filled := true;
         END IF;

         is_confirmed := field_name = ANY(confirmed_fields);

         -- Pontuação baseada em preenchimento E confirmação
         IF is_filled AND is_confirmed THEN
             score := score + 10.0; 
         ELSE
             pending_fields := array_append(pending_fields, field_name);
             is_adapted := false; 
         END IF;
     END LOOP;

     -- Avalia campos secundários (Total 30 pontos)
     FOREACH field_name IN ARRAY other_fields LOOP
         field_val := profile_data->field_name;
         
         IF field_val IS NULL OR field_val = 'null'::jsonb THEN
             is_filled := false;
         ELSIF field_name = 'brand_palette' THEN
             is_filled := (field_val->>'primary') IS NOT NULL AND length(trim(field_val->>'primary')) > 0;
         ELSIF jsonb_typeof(field_val) = 'array' THEN
             is_filled := jsonb_array_length(field_val) > 0;
         ELSIF jsonb_typeof(field_val) = 'string' THEN
             is_filled := length(trim(field_val->>0)) > 0;
         ELSE
             is_filled := true;
         END IF;

         IF is_filled THEN
             score := score + 5.0; -- 6 campos secundários * 5 = 30
         ELSE
             pending_fields := array_append(pending_fields, field_name);
         END IF;
     END LOOP;

     -- Perfil de Bootstrap recém criado nunca é adaptado até o primeiro salvamento/review manual
     IF (profile_data->>'profile_source' = 'bootstrap' AND profile_data->>'profile_status' = 'pending_review') THEN
         is_adapted := false;
     END IF;

     RETURN jsonb_build_object(
         'completeness', LEAST(ROUND(score::numeric), 100),
         'pending_fields', to_jsonb(pending_fields),
         'is_adapted', is_adapted
     );
 END;
 $function$;