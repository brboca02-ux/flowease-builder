CREATE OR REPLACE FUNCTION public.calculate_profile_metrics(profile_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    score INT := 0;
    pending_fields TEXT[] := ARRAY[]::TEXT[];
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'primary_cta', 'communication_tone', 'services_list', 'monitored_keywords'];
    -- Sync with frontend: removed main_goal, added market_focus
    other_fields TEXT[] := ARRAY['target_audience', 'signature_phrases', 'brand_palette', 'short_description', 'site_url', 'market_focus'];
    field_name TEXT;
    field_val JSONB;
    confirmed_fields TEXT[];
    is_filled BOOLEAN;
BEGIN
    confirmed_fields := ARRAY(SELECT jsonb_array_elements_text(COALESCE(profile_data->'confirmed_fields', '[]'::jsonb)));
    
    -- Critical fields (70 points total)
    FOREACH field_name IN ARRAY critical_fields LOOP
        field_val := profile_data->field_name;
        is_filled := field_val IS NOT NULL AND field_val <> 'null'::jsonb AND (
            CASE 
                WHEN jsonb_typeof(field_val) = 'array' THEN jsonb_array_length(field_val) > 0
                WHEN jsonb_typeof(field_val) = 'string' THEN length(trim(field_val->>0)) > 0
                ELSE true
            END
        );
        
        IF is_filled AND (field_name = ANY(confirmed_fields)) THEN
            score := score + 10;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
        END IF;
    END LOOP;
    
    -- Other fields (30 points total, ~5 pts each for 6 fields)
    FOREACH field_name IN ARRAY other_fields LOOP
        field_val := profile_data->field_name;
        is_filled := field_val IS NOT NULL AND field_val <> 'null'::jsonb AND (
            CASE 
                WHEN field_name = 'brand_palette' THEN (field_val->'primary') IS NOT NULL
                WHEN jsonb_typeof(field_val) = 'array' THEN jsonb_array_length(field_val) > 0
                WHEN jsonb_typeof(field_val) = 'string' THEN length(trim(field_val->>0)) > 0
                ELSE true
            END
        );
        
        IF is_filled THEN
            score := score + 5;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
        END IF;
    END LOOP;

    RETURN jsonb_build_object(
        'completeness', LEAST(score, 100),
        'pending_fields', to_jsonb(pending_fields),
        'is_adapted', (score >= 70 AND pending_fields <@ other_fields) -- All critical confirmed
    );
END;
$function$;