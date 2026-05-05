-- Update calculate_profile_metrics to ignore confidence
CREATE OR REPLACE FUNCTION public.calculate_profile_metrics(profile_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
AS $function$
DECLARE
    score INT := 0;
    pending_fields TEXT[] := ARRAY[]::TEXT[];
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'primary_cta', 'communication_tone', 'services_list', 'monitored_keywords'];
    other_fields TEXT[] := ARRAY['target_audience', 'signature_phrases', 'brand_palette', 'short_description', 'site_url', 'market_focus'];
    field_name TEXT;
    field_val JSONB;
    confirmed_fields TEXT[];
    is_filled BOOLEAN;
BEGIN
    confirmed_fields := ARRAY(SELECT jsonb_array_elements_text(COALESCE(profile_data->'confirmed_fields', '[]'::jsonb)));
    
    -- Critical fields (70 points total) - 10 points each ONLY if confirmed AND filled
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
    
    -- Other fields (30 points total, 5 pts each for 6 fields) - Only if filled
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
        'is_adapted', (score >= 70 AND NOT (pending_fields && critical_fields))
    );
END;
$function$;

-- Update validate_and_upsert_content_profile to ensure it doesn't reinject confidence thresholds if they existed
CREATE OR REPLACE FUNCTION public.validate_and_upsert_content_profile(profile_patch jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
AS $function$
DECLARE
    curr_user_id UUID := auth.uid();
    existing_profile JSONB;
    merged_profile JSONB;
    metrics JSONB;
    final_data JSONB;
    sanitized_confirmed_fields TEXT[] := ARRAY[]::TEXT[];
    field_name TEXT;
    field_val JSONB;
    is_filled BOOLEAN;
    actual_changes TEXT[] := ARRAY[]::TEXT[];
    p_key TEXT;
    p_val JSONB;
    validation_errors JSONB := '[]'::jsonb;
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'primary_cta', 'communication_tone', 'services_list', 'monitored_keywords'];
    restricted_fields TEXT[] := ARRAY['user_id', 'profile_completeness', 'pending_fields', 'is_adapted', 'created_at', 'updated_at', 'access_level'];
    
    -- Sanitization variables
    s_monitored_keywords TEXT[] := ARRAY[]::TEXT[];
    s_excluded_keywords TEXT[] := ARRAY[]::TEXT[];
    s_competitor_terms TEXT[] := ARRAY[]::TEXT[];
    s_services_list TEXT[] := ARRAY[]::TEXT[];
    s_preferred_sources TEXT[] := ARRAY[]::TEXT[];
    s_market_focus TEXT;
    s_site_url TEXT;
    s_palette JSONB;
BEGIN
    IF curr_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Clean restricted fields
    FOREACH field_name IN ARRAY restricted_fields LOOP
        profile_patch := profile_patch - field_name;
    END LOOP;

    -- Clean ghost fields
    profile_patch := profile_patch - 'voice_tone' - 'main_goal';

    ---------------------------------------------------------
    -- BACKEND SANITIZATION
    ---------------------------------------------------------
    
    IF profile_patch ? 'monitored_keywords' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_monitored_keywords
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'monitored_keywords', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('monitored_keywords', to_jsonb(COALESCE(s_monitored_keywords, ARRAY[]::TEXT[])));
    END IF;

    IF profile_patch ? 'excluded_keywords' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_excluded_keywords
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'excluded_keywords', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('excluded_keywords', to_jsonb(COALESCE(s_excluded_keywords, ARRAY[]::TEXT[])));
    END IF;
    
    IF profile_patch ? 'competitor_terms' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_competitor_terms
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'competitor_terms', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('competitor_terms', to_jsonb(COALESCE(s_competitor_terms, ARRAY[]::TEXT[])));
    END IF;

    IF profile_patch ? 'services_list' THEN
        SELECT array_agg(DISTINCT trim(x)) INTO s_services_list
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'services_list', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('services_list', to_jsonb(COALESCE(s_services_list, ARRAY[]::TEXT[])));
    END IF;

    IF profile_patch ? 'preferred_sources' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_preferred_sources
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'preferred_sources', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('preferred_sources', to_jsonb(COALESCE(s_preferred_sources, ARRAY[]::TEXT[])));
    END IF;

    IF profile_patch ? 'market_focus' THEN
        s_market_focus := profile_patch->>'market_focus';
        IF s_market_focus NOT IN ('local', 'regional', 'nacional', 'global') THEN
            profile_patch := profile_patch || jsonb_build_object('market_focus', 'nacional');
        END IF;
    END IF;

    IF profile_patch ? 'brand_palette' THEN
        s_palette := profile_patch->'brand_palette';
        IF jsonb_typeof(s_palette) = 'object' THEN
            s_palette := jsonb_build_object(
                'primary', CASE WHEN (s_palette->>'primary') ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$' THEN s_palette->>'primary' ELSE NULL END,
                'secondary', CASE WHEN (s_palette->>'secondary') ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$' THEN s_palette->>'secondary' ELSE NULL END,
                'accent', CASE WHEN (s_palette->>'accent') ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$' THEN s_palette->>'accent' ELSE NULL END
            );
            profile_patch := profile_patch || jsonb_build_object('brand_palette', s_palette);
        END IF;
    END IF;

    IF profile_patch ? 'site_url' AND length(trim(profile_patch->>'site_url')) > 0 THEN
        s_site_url := trim(profile_patch->>'site_url');
        IF s_site_url NOT LIKE 'http%' THEN
            s_site_url := 'https://' || s_site_url;
        END IF;
        profile_patch := profile_patch || jsonb_build_object('site_url', s_site_url);
    END IF;

    -- Fetch existing profile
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

    -- Validate confirmed fields
    FOR field_name IN SELECT jsonb_array_elements_text(COALESCE(merged_profile->'confirmed_fields', '[]'::jsonb)) LOOP
        field_val := merged_profile->field_name;
        
        IF field_val IS NOT NULL AND field_val <> 'null'::jsonb THEN
            is_filled := CASE 
                WHEN jsonb_typeof(field_val) = 'array' THEN jsonb_array_length(field_val) > 0
                WHEN jsonb_typeof(field_val) = 'string' THEN length(trim(field_val->>0)) > 0
                ELSE true
            END;
            
            IF is_filled THEN
                IF NOT (field_name = ANY(sanitized_confirmed_fields)) THEN
                    sanitized_confirmed_fields := array_append(sanitized_confirmed_fields, field_name);
                END IF;
            ELSIF field_name = ANY(critical_fields) THEN
                validation_errors := validation_errors || jsonb_build_object('field', field_name, 'message', 'Campo obrigatório vazio');
            END IF;
        ELSIF field_name = ANY(critical_fields) THEN
             validation_errors := validation_errors || jsonb_build_object('field', field_name, 'message', 'Campo ausente');
        END IF;
    END LOOP;
    
    IF jsonb_array_length(validation_errors) > 0 THEN
        RETURN jsonb_build_object(
            'success', false,
            'errors', validation_errors
        );
    END IF;

    merged_profile := merged_profile || jsonb_build_object('confirmed_fields', to_jsonb(sanitized_confirmed_fields));
    
    -- Calculate metrics
    metrics := public.calculate_profile_metrics(merged_profile);
    
    -- Prepare final data and Upsert
    INSERT INTO public.user_content_profile (
        user_id, company_name, niche, niche_category, niche_custom, 
        core_offer, target_audience, communication_tone, primary_cta, 
        short_description, site_url, monitored_keywords, excluded_keywords, 
        preferred_sources, market_focus, competitor_terms, services_list, 
        brand_palette, signature_phrases, forbidden_topics, fields_metadata, 
        confirmed_fields, profile_completeness, pending_fields, is_adapted, 
        profile_status, updated_at
    ) VALUES (
        curr_user_id,
        merged_profile->>'company_name',
        merged_profile->>'niche',
        merged_profile->>'niche_category',
        merged_profile->>'niche_custom',
        merged_profile->>'core_offer',
        merged_profile->>'target_audience',
        merged_profile->>'communication_tone',
        merged_profile->>'primary_cta',
        merged_profile->>'short_description',
        merged_profile->>'site_url',
        COALESCE(s_monitored_keywords, ARRAY(SELECT jsonb_array_elements_text(COALESCE(merged_profile->'monitored_keywords', '[]'::jsonb)))),
        COALESCE(s_excluded_keywords, ARRAY(SELECT jsonb_array_elements_text(COALESCE(merged_profile->'excluded_keywords', '[]'::jsonb)))),
        COALESCE(s_preferred_sources, ARRAY(SELECT jsonb_array_elements_text(COALESCE(merged_profile->'preferred_sources', '[]'::jsonb)))),
        merged_profile->>'market_focus',
        COALESCE(s_competitor_terms, ARRAY(SELECT jsonb_array_elements_text(COALESCE(merged_profile->'competitor_terms', '[]'::jsonb)))),
        COALESCE(s_services_list, ARRAY(SELECT jsonb_array_elements_text(COALESCE(merged_profile->'services_list', '[]'::jsonb)))),
        COALESCE(merged_profile->'brand_palette', '{}'::jsonb),
        COALESCE(merged_profile->'signature_phrases', '[]'::jsonb),
        COALESCE(merged_profile->'forbidden_topics', '[]'::jsonb),
        COALESCE(merged_profile->'fields_metadata', '{}'::jsonb),
        sanitized_confirmed_fields,
        (metrics->>'completeness')::INT,
        metrics->'pending_fields',
        (metrics->>'is_adapted')::BOOLEAN,
        CASE WHEN (metrics->>'is_adapted')::BOOLEAN THEN 'active' ELSE 'pending_review' END,
        now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
        company_name = EXCLUDED.company_name,
        niche = EXCLUDED.niche,
        niche_category = EXCLUDED.niche_category,
        niche_custom = EXCLUDED.niche_custom,
        core_offer = EXCLUDED.core_offer,
        target_audience = EXCLUDED.target_audience,
        communication_tone = EXCLUDED.communication_tone,
        primary_cta = EXCLUDED.primary_cta,
        short_description = EXCLUDED.short_description,
        site_url = EXCLUDED.site_url,
        monitored_keywords = EXCLUDED.monitored_keywords,
        excluded_keywords = EXCLUDED.excluded_keywords,
        preferred_sources = EXCLUDED.preferred_sources,
        market_focus = EXCLUDED.market_focus,
        competitor_terms = EXCLUDED.competitor_terms,
        services_list = EXCLUDED.services_list,
        brand_palette = EXCLUDED.brand_palette,
        signature_phrases = EXCLUDED.signature_phrases,
        forbidden_topics = EXCLUDED.forbidden_topics,
        fields_metadata = EXCLUDED.fields_metadata,
        confirmed_fields = EXCLUDED.confirmed_fields,
        profile_completeness = EXCLUDED.profile_completeness,
        pending_fields = EXCLUDED.pending_fields,
        is_adapted = EXCLUDED.is_adapted,
        profile_status = EXCLUDED.profile_status,
        updated_at = EXCLUDED.updated_at
    RETURNING * INTO final_data;

    RETURN to_jsonb(final_data);
END;
$function$;
