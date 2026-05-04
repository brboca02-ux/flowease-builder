-- 1. Migrate data from voice_tone to communication_tone if communication_tone is null
UPDATE public.user_content_profile 
SET communication_tone = voice_tone 
WHERE communication_tone IS NULL AND voice_tone IS NOT NULL;

-- 2. Drop obsolete column voice_tone
ALTER TABLE public.user_content_profile DROP COLUMN IF EXISTS voice_tone;
ALTER TABLE public.profile_audit_log DROP COLUMN IF EXISTS voice_tone;

-- 3. Update calculate_profile_metrics to be strictly secure and use communication_tone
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
    other_fields TEXT[] := ARRAY['target_audience', 'signature_phrases', 'main_goal', 'brand_palette', 'short_description', 'site_url'];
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
    
    -- Other fields (30 points total)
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

-- 4. Update validate_and_upsert_content_profile to remove voice_tone mapping and improve security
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
    -- List of fields that users ARE NOT allowed to update directly via this RPC
    restricted_fields TEXT[] := ARRAY['user_id', 'profile_completeness', 'pending_fields', 'is_adapted', 'created_at', 'updated_at', 'access_level'];
BEGIN
    IF curr_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Clean restricted fields from patch to prevent bypass
    FOREACH field_name IN ARRAY restricted_fields LOOP
        profile_patch := profile_patch - field_name;
    END LOOP;

    -- Fetch existing profile (OWNERSHIP CHECK is implicit by user_id = curr_user_id)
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
        
        -- Reject obsolete field name if sent
        IF field_name = 'voice_tone' THEN 
            validation_errors := validation_errors || jsonb_build_object('field', 'voice_tone', 'message', 'Campo obsoleto. Use communication_tone.');
            CONTINUE;
        END IF;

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
                validation_errors := validation_errors || jsonb_build_object('field', field_name, 'message', 'Campo obrigatório não preenchido');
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

    -- UPSERT with explicit columns to avoid dynamic SQL risks
    INSERT INTO public.user_content_profile (
        user_id, company_name, niche, niche_category, niche_custom, core_offer, short_description, 
        site_url, primary_cta, communication_tone, target_audience, brand_palette,
        services_list, monitored_keywords, excluded_keywords, preferred_sources,
        market_focus, last_trends_reset_at, content_angles, diagnostic_queries,
        trend_queries, service_groups, confirmed_fields, fields_metadata,
        profile_completeness, pending_fields, is_adapted, profile_status,
        profile_source, updated_at
    ) VALUES (
        curr_user_id,
        (final_data->>'company_name'),
        (final_data->>'niche'),
        (final_data->>'niche_category'),
        (final_data->>'niche_custom'),
        (final_data->>'core_offer'),
        (final_data->>'short_description'),
        (final_data->>'site_url'),
        (final_data->>'primary_cta'),
        (final_data->>'communication_tone'),
        (final_data->>'target_audience'),
        (final_data->'brand_palette'),
        COALESCE((final_data->'services_list'), '[]'::jsonb),
        COALESCE((final_data->'monitored_keywords'), '[]'::jsonb),
        COALESCE((final_data->'excluded_keywords'), '[]'::jsonb),
        COALESCE((final_data->'preferred_sources'), '[]'::jsonb),
        (final_data->>'market_focus'),
        (final_data->>'last_trends_reset_at')::TIMESTAMPTZ,
        COALESCE((final_data->'content_angles'), '[]'::jsonb),
        COALESCE((final_data->'diagnostic_queries'), '[]'::jsonb),
        COALESCE((final_data->'trend_queries'), '[]'::jsonb),
        COALESCE((final_data->'service_groups'), '{}'::jsonb),
        COALESCE((final_data->'confirmed_fields'), '[]'::jsonb),
        COALESCE((final_data->'fields_metadata'), '{}'::jsonb),
        (final_data->>'profile_completeness')::INT,
        COALESCE((final_data->'pending_fields'), '[]'::jsonb),
        (final_data->>'is_adapted')::BOOLEAN,
        (final_data->>'profile_status'),
        (final_data->>'profile_source'),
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
        communication_tone = EXCLUDED.communication_tone,
        target_audience = EXCLUDED.target_audience,
        brand_palette = EXCLUDED.brand_palette,
        services_list = EXCLUDED.services_list,
        monitored_keywords = EXCLUDED.monitored_keywords,
        excluded_keywords = EXCLUDED.excluded_keywords,
        preferred_sources = EXCLUDED.preferred_sources,
        market_focus = EXCLUDED.market_focus,
        last_trends_reset_at = EXCLUDED.last_trends_reset_at,
        content_angles = EXCLUDED.content_angles,
        diagnostic_queries = EXCLUDED.diagnostic_queries,
        trend_queries = EXCLUDED.trend_queries,
        service_groups = EXCLUDED.service_groups,
        confirmed_fields = EXCLUDED.confirmed_fields,
        fields_metadata = EXCLUDED.fields_metadata,
        profile_completeness = EXCLUDED.profile_completeness,
        pending_fields = EXCLUDED.pending_fields,
        is_adapted = EXCLUDED.is_adapted,
        profile_status = EXCLUDED.profile_status,
        updated_at = now();

    RETURN final_data || jsonb_build_object('success', true, 'actual_changes', to_jsonb(actual_changes));
END;
$function$;
