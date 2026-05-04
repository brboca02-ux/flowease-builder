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
    -- BACKEND SANITIZATION (The Final Barrier)
    ---------------------------------------------------------
    
    -- Monitored Keywords (Trim + Lowercase + Distinct)
    IF profile_patch ? 'monitored_keywords' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_monitored_keywords
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'monitored_keywords', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('monitored_keywords', to_jsonb(COALESCE(s_monitored_keywords, ARRAY[]::TEXT[])));
    END IF;

    -- Excluded Keywords (Trim + Lowercase + Distinct)
    IF profile_patch ? 'excluded_keywords' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_excluded_keywords
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'excluded_keywords', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('excluded_keywords', to_jsonb(COALESCE(s_excluded_keywords, ARRAY[]::TEXT[])));
    END IF;
    
    -- Competitor Terms (Trim + Lowercase + Distinct)
    IF profile_patch ? 'competitor_terms' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_competitor_terms
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'competitor_terms', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('competitor_terms', to_jsonb(COALESCE(s_competitor_terms, ARRAY[]::TEXT[])));
    END IF;

    -- Services List (Trim + Distinct)
    IF profile_patch ? 'services_list' THEN
        SELECT array_agg(DISTINCT trim(x)) INTO s_services_list
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'services_list', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('services_list', to_jsonb(COALESCE(s_services_list, ARRAY[]::TEXT[])));
    END IF;

    -- Preferred Sources (Trim + Lowercase + Distinct)
    IF profile_patch ? 'preferred_sources' THEN
        SELECT array_agg(DISTINCT lower(trim(x))) INTO s_preferred_sources
        FROM jsonb_array_elements_text(COALESCE(profile_patch->'preferred_sources', '[]'::jsonb)) x
        WHERE length(trim(x)) > 0;
        profile_patch := profile_patch || jsonb_build_object('preferred_sources', to_jsonb(COALESCE(s_preferred_sources, ARRAY[]::TEXT[])));
    END IF;

    -- Market Focus
    IF profile_patch ? 'market_focus' THEN
        s_market_focus := profile_patch->>'market_focus';
        IF s_market_focus NOT IN ('local', 'regional', 'nacional', 'global') THEN
            profile_patch := profile_patch || jsonb_build_object('market_focus', 'nacional');
        END IF;
    END IF;

    -- Brand Palette (HEX Validation)
    IF profile_patch ? 'brand_palette' THEN
        s_palette := profile_patch->'brand_palette';
        IF jsonb_typeof(s_palette) = 'object' THEN
            -- Ensure keys are present and values are valid hex if not empty
            s_palette := jsonb_build_object(
                'primary', CASE WHEN (s_palette->>'primary') ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$' THEN s_palette->>'primary' ELSE NULL END,
                'secondary', CASE WHEN (s_palette->>'secondary') ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$' THEN s_palette->>'secondary' ELSE NULL END,
                'accent', CASE WHEN (s_palette->>'accent') ~ '^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$' THEN s_palette->>'accent' ELSE NULL END
            );
            profile_patch := profile_patch || jsonb_build_object('brand_palette', s_palette);
        END IF;
    END IF;

    -- Site URL
    IF profile_patch ? 'site_url' AND length(trim(profile_patch->>'site_url')) > 0 THEN
        s_site_url := trim(profile_patch->>'site_url');
        IF s_site_url NOT LIKE 'http%' THEN
            s_site_url := 'https://' || s_site_url;
        END IF;
        profile_patch := profile_patch || jsonb_build_object('site_url', s_site_url);
    END IF;

    ---------------------------------------------------------
    -- End Sanitization
    ---------------------------------------------------------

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

    -- Track changes for audit
    FOR p_key, p_val IN SELECT * FROM jsonb_each(profile_patch) LOOP
        IF existing_profile->p_key IS DISTINCT FROM p_val THEN
            actual_changes := array_append(actual_changes, p_key);
        END IF;
    END LOOP;

    merged_profile := merged_profile || jsonb_build_object('confirmed_fields', to_jsonb(sanitized_confirmed_fields));
    
    -- Calculate metrics
    metrics := public.calculate_profile_metrics(merged_profile);
    
    -- Prepare final data
    final_data := merged_profile || jsonb_build_object(
        'profile_completeness', (metrics->>'completeness')::INT,
        'pending_fields', metrics->'pending_fields',
        'is_adapted', (metrics->>'is_adapted')::BOOLEAN,
        'profile_status', CASE WHEN (metrics->>'is_adapted')::BOOLEAN THEN 'active' ELSE 'pending_review' END,
        'updated_at', now()
    );

    -- Perform actual update
    INSERT INTO public.user_content_profile (
        user_id, company_name, niche, niche_category, niche_custom, 
        core_offer, target_audience, communication_tone, primary_cta, 
        short_description, site_url, monitored_keywords, excluded_keywords, 
        preferred_sources, market_focus, competitor_terms, services_list, 
        brand_palette, signature_phrases, forbidden_topics, fields_metadata, 
        confirmed_fields, profile_completeness, pending_fields, is_adapted, 
        profile_status, updated_at
    ) VALUES (
        (final_data->>'user_id')::UUID,
        (final_data->>'company_name'),
        (final_data->>'niche'),
        (final_data->>'niche_category'),
        (final_data->>'niche_custom'),
        (final_data->>'core_offer'),
        (final_data->>'target_audience'),
        (final_data->>'communication_tone'),
        (final_data->>'primary_cta'),
        (final_data->>'short_description'),
        (final_data->>'site_url'),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'monitored_keywords', '[]'::jsonb)) x),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'excluded_keywords', '[]'::jsonb)) x),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'preferred_sources', '[]'::jsonb)) x),
        (final_data->>'market_focus'),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'competitor_terms', '[]'::jsonb)) x),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'services_list', '[]'::jsonb)) x),
        (final_data->'brand_palette'),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'signature_phrases', '[]'::jsonb)) x),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'forbidden_topics', '[]'::jsonb)) x),
        (final_data->'fields_metadata'),
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'confirmed_fields', '[]'::jsonb)) x),
        (final_data->'profile_completeness')::INT,
        (SELECT array_agg(x) FROM jsonb_array_elements_text(COALESCE(final_data->'pending_fields', '[]'::jsonb)) x),
        (final_data->'is_adapted')::BOOLEAN,
        (final_data->>'profile_status'),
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
        updated_at = EXCLUDED.updated_at;

    -- Audit log
    IF array_length(actual_changes, 1) > 0 THEN
        INSERT INTO public.profile_audit_log (user_id, changed_fields, previous_state, new_state)
        VALUES (curr_user_id, actual_changes, existing_profile, final_data);
    END IF;

    RETURN final_data;
END;
$function$;