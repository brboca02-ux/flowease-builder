CREATE OR REPLACE FUNCTION public.calculate_profile_metrics(profile_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'short_description', 'site_url', 'primary_cta', 'communication_tone', 'service_topics', 'monitored_keywords'];
    other_fields TEXT[] := ARRAY['target_audience', 'signature_phrases', 'main_goal', 'brand_palette'];
    score INT := 0;
    pending_fields TEXT[] := ARRAY[]::TEXT[];
    unconfirmed_fields TEXT[] := ARRAY[]::TEXT[];
    confirmed_fields TEXT[] := ARRAY[]::TEXT[];
    field_name TEXT;
    field_value JSONB;
    is_filled BOOLEAN;
    is_confirmed BOOLEAN;
    is_adapted BOOLEAN;
    completeness INT;
BEGIN
    -- Extract confirmed fields safely
    IF profile_data ? 'confirmed_fields' AND jsonb_typeof(profile_data->'confirmed_fields') = 'array' THEN
        SELECT ARRAY_AGG(x)::TEXT[] INTO confirmed_fields FROM jsonb_array_elements_text(profile_data->'confirmed_fields') x;
    END IF;

    -- Process Critical Fields (10 pts each)
    FOREACH field_name IN ARRAY critical_fields
    LOOP
        field_value := profile_data->field_name;
        
        -- Handle both string and array fields (like service_topics or monitored_keywords if stored as array)
        is_filled := field_value IS NOT NULL AND field_value != 'null'::jsonb AND 
                    ((jsonb_typeof(field_value) = 'string' AND length(trim(field_value->>0)) > 0) OR
                     (jsonb_typeof(field_value) = 'array' AND jsonb_array_length(field_value) > 0));
        
        is_confirmed := confirmed_fields @> ARRAY[field_name];

        IF is_confirmed AND is_filled THEN
            score := score + 10;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
            IF is_filled THEN
                unconfirmed_fields := array_append(unconfirmed_fields, field_name);
            END IF;
        END IF;
    END LOOP;

    -- Process Other Fields (7.5 pts each)
    FOREACH field_name IN ARRAY other_fields
    LOOP
        field_value := profile_data->field_name;
        IF field_name = 'brand_palette' THEN
            is_filled := field_value IS NOT NULL AND field_value != 'null'::jsonb AND field_value ? 'primary' AND length(trim(field_value->>'primary')) > 0;
        ELSE
            is_filled := field_value IS NOT NULL AND field_value != 'null'::jsonb AND 
                        ((jsonb_typeof(field_value) = 'string' AND length(trim(field_value->>0)) > 0) OR
                         (jsonb_typeof(field_value) = 'array' AND jsonb_array_length(field_value) > 0));
        END IF;

        IF is_filled THEN
            score := score + 7.5;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
        END IF;
    END LOOP;

    -- Final Logic
    completeness := LEAST(score, 100);
    
    -- is_adapted requires all critical fields filled AND confirmed
    is_adapted := TRUE;
    FOREACH field_name IN ARRAY critical_fields
    LOOP
        field_value := profile_data->field_name;
        is_filled := field_value IS NOT NULL AND field_value != 'null'::jsonb AND 
                    ((jsonb_typeof(field_value) = 'string' AND length(trim(field_value->>0)) > 0) OR
                     (jsonb_typeof(field_value) = 'array' AND jsonb_array_length(field_value) > 0));
        IF NOT (confirmed_fields @> ARRAY[field_name] AND is_filled) THEN
            is_adapted := FALSE;
            EXIT;
        END IF;
    END LOOP;
    
    -- Pure bootstrap can't be adapted if status is still pending_review
    IF (profile_data->>'profile_source' = 'bootstrap' AND profile_data->>'profile_status' = 'pending_review') THEN
        is_adapted := FALSE;
    END IF;

    RETURN jsonb_build_object(
        'completeness', completeness,
        'pending_fields', to_jsonb(pending_fields),
        'unconfirmed_fields', to_jsonb(unconfirmed_fields),
        'is_adapted', is_adapted
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.validate_and_upsert_content_profile(profile_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    curr_user_id UUID := auth.uid();
    existing_profile JSONB;
    merged_profile JSONB;
    metrics JSONB;
    final_data JSONB;
    result JSONB;
BEGIN
    IF curr_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Fetch existing profile or empty
    SELECT to_jsonb(p) INTO existing_profile FROM public.user_content_profile p WHERE user_id = curr_user_id;
    IF existing_profile IS NULL THEN
        existing_profile := jsonb_build_object(
            'user_id', curr_user_id, 
            'profile_status', 'pending_review', 
            'profile_source', 'user',
            'confirmed_fields', '[]'::jsonb,
            'fields_metadata', '{}'::jsonb
        );
    END IF;

    -- Merge patch
    merged_profile := existing_profile || profile_patch;
    
    -- Calculate metrics in backend (Source of Truth)
    metrics := public.calculate_profile_metrics(merged_profile);
    
    -- Prepare final data
    final_data := merged_profile || jsonb_build_object(
        'profile_completeness', (metrics->>'completeness')::INT,
        'pending_fields', metrics->'pending_fields',
        'is_adapted', (metrics->>'is_adapted')::BOOLEAN,
        'profile_status', CASE WHEN (metrics->>'is_adapted')::BOOLEAN THEN 'active' ELSE 'pending_review' END,
        'updated_at', now()
    );

    -- Perform UPSERT
    INSERT INTO public.user_content_profile (
        user_id, company_name, niche, niche_category, niche_custom, core_offer, short_description, 
        site_url, primary_cta, voice_tone, communication_tone, target_audience, brand_palette,
        signature_phrases, forbidden_topics, monitored_keywords, excluded_keywords, 
        preferred_sources, market_focus, competitor_terms, services_list, 
        confirmed_fields, fields_metadata, profile_completeness, pending_fields, 
        is_adapted, profile_status, last_trends_reset_at, updated_at
    )
    VALUES (
        curr_user_id,
        final_data->>'company_name',
        final_data->>'niche',
        final_data->>'niche_category',
        final_data->>'niche_custom',
        final_data->>'core_offer',
        final_data->>'short_description',
        final_data->>'site_url',
        final_data->>'primary_cta',
        final_data->>'voice_tone',
        COALESCE(final_data->>'communication_tone', final_data->>'voice_tone'),
        final_data->>'target_audience',
        final_data->'brand_palette',
        final_data->'signature_phrases',
        final_data->'forbidden_topics',
        final_data->'monitored_keywords',
        final_data->'excluded_keywords',
        final_data->'preferred_sources',
        final_data->>'market_focus',
        final_data->'competitor_terms',
        final_data->'services_list',
        final_data->'confirmed_fields',
        final_data->'fields_metadata',
        (final_data->>'profile_completeness')::INT,
        final_data->'pending_fields',
        (final_data->>'is_adapted')::BOOLEAN,
        final_data->>'profile_status',
        final_data->>'last_trends_reset_at',
        now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
        company_name = EXCLUDED.company_name,
        niche = EXCLUDED.niche,
        niche_category = EXCLUDED.niche_category,
        niche_custom = EXCLUDED.niche_custom,
        core_offer = EXCLUDED.core_offer,
        short_description = EXCLUDED.short_description,
        site_url = EXCLUDED.site_url,
        primary_cta = EXCLUDED.primary_cta,
        voice_tone = EXCLUDED.voice_tone,
        communication_tone = EXCLUDED.communication_tone,
        target_audience = EXCLUDED.target_audience,
        brand_palette = EXCLUDED.brand_palette,
        signature_phrases = EXCLUDED.signature_phrases,
        forbidden_topics = EXCLUDED.forbidden_topics,
        monitored_keywords = EXCLUDED.monitored_keywords,
        excluded_keywords = EXCLUDED.excluded_keywords,
        preferred_sources = EXCLUDED.preferred_sources,
        market_focus = EXCLUDED.market_focus,
        competitor_terms = EXCLUDED.competitor_terms,
        services_list = EXCLUDED.services_list,
        confirmed_fields = EXCLUDED.confirmed_fields,
        fields_metadata = EXCLUDED.fields_metadata,
        profile_completeness = EXCLUDED.profile_completeness,
        pending_fields = EXCLUDED.pending_fields,
        is_adapted = EXCLUDED.is_adapted,
        profile_status = EXCLUDED.profile_status,
        last_trends_reset_at = EXCLUDED.last_trends_reset_at,
        updated_at = EXCLUDED.updated_at
    RETURNING to_jsonb(public.user_content_profile.*) INTO result;

    -- Log audit event
    INSERT INTO public.profile_audit_log (user_id, event_type, details)
    VALUES (curr_user_id, 'profile_upsert_validated', jsonb_build_object(
        'completeness', (metrics->>'completeness')::INT,
        'is_adapted', (metrics->>'is_adapted')::BOOLEAN
    ));

    RETURN result;
END;
$function$;