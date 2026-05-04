-- 1. Fix the trigger function first to allow updates
CREATE OR REPLACE FUNCTION public.handle_profile_updates()
 RETURNS TRIGGER
 LANGUAGE plpgsql
 AS $$
DECLARE
    field_item TEXT;
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'site_url', 'primary_cta', 'communication_tone', 'short_description'];
    changed BOOLEAN := false;
    old_val TEXT;
    new_val TEXT;
    old_meta JSONB;
    new_meta JSONB;
    current_confirmed TEXT[];
BEGIN
    current_confirmed := NEW.confirmed_fields;

    FOREACH field_item IN ARRAY critical_fields
    LOOP
        -- Check if value changed using dynamic SQL to handle different column types safely
        EXECUTE format('SELECT ($1).%I::text, ($2).%I::text', field_item, field_item) 
        USING OLD, NEW INTO old_val, new_val;

        IF (old_val IS DISTINCT FROM new_val) THEN
            -- Reset confirmation for this field
            current_confirmed := array_remove(current_confirmed, field_item);
            changed := true;

            -- Log to audit
            old_meta := OLD.fields_metadata->field_item;
            new_meta := NEW.fields_metadata->field_item;

            INSERT INTO public.profile_audit_log (
                user_id, field_name, old_value, new_value, 
                old_source, new_source, changed_by
            ) VALUES (
                NEW.user_id, 
                field_item, 
                old_val, 
                new_val, 
                old_meta->>'source', 
                new_meta->>'source', 
                auth.uid()
            );
        END IF;
    END LOOP;

    IF changed THEN
        NEW.confirmed_fields := current_confirmed;
    END IF;

    RETURN NEW;
END;
$$;

-- 2. Update calculate_profile_metrics to remove main_goal and align logic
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
    other_fields TEXT[] := ARRAY['target_audience', 'signature_phrases', 'brand_palette', 'short_description', 'site_url'];
    field_name TEXT;
    field_val JSONB;
    confirmed_fields TEXT[];
    is_filled BOOLEAN;
BEGIN
    confirmed_fields := ARRAY(SELECT jsonb_array_elements_text(COALESCE(profile_data->'confirmed_fields', '[]'::jsonb)));
    
    -- Critical fields (10 points each)
    FOREACH field_name IN ARRAY critical_fields LOOP
        field_val := profile_data->field_name;
        is_filled := field_val IS NOT NULL AND field_val <> 'null'::jsonb AND (
            CASE 
                WHEN jsonb_typeof(field_val) = 'array' THEN jsonb_array_length(field_val) > 0
                WHEN jsonb_typeof(field_val) = 'string' THEN length(trim(field_val#>>'{}')) > 0
                ELSE true
            END
        );
        
        IF is_filled AND (field_name = ANY(confirmed_fields)) THEN
            score := score + 10;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
        END IF;
    END LOOP;
    
    -- Other fields (6 points each to reach 30)
    FOREACH field_name IN ARRAY other_fields LOOP
        field_val := profile_data->field_name;
        is_filled := field_val IS NOT NULL AND field_val <> 'null'::jsonb AND (
            CASE 
                WHEN field_name = 'brand_palette' THEN (field_val->'primary') IS NOT NULL AND length(trim(field_val->>'primary')) > 0
                WHEN jsonb_typeof(field_val) = 'array' THEN jsonb_array_length(field_val) > 0
                WHEN jsonb_typeof(field_val) = 'string' THEN length(trim(field_val#>>'{}')) > 0
                ELSE true
            END
        );
        
        IF is_filled THEN
            score := score + 6;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
        END IF;
    END LOOP;

    RETURN jsonb_build_object(
        'completeness', LEAST(score, 100),
        'pending_fields', to_jsonb(pending_fields),
        'is_adapted', (score >= 70 AND pending_fields <@ other_fields)
    );
END;
$function$;

-- 3. Update existing profiles
UPDATE public.user_content_profile p
SET 
  profile_completeness = (m.metrics->>'completeness')::INT,
  pending_fields = ARRAY(SELECT jsonb_array_elements_text(m.metrics->'pending_fields')),
  is_adapted = (m.metrics->>'is_adapted')::BOOLEAN
FROM (
  SELECT user_id, public.calculate_profile_metrics(to_jsonb(user_content_profile)) as metrics
  FROM public.user_content_profile
) as m
WHERE p.user_id = m.user_id;
