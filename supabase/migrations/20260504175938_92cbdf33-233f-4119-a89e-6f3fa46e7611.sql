-- Atualiza a função calculate_profile_metrics para ser a fonte única de verdade
CREATE OR REPLACE FUNCTION public.calculate_profile_metrics(profile_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
AS $$
DECLARE
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'short_description', 'site_url', 'primary_cta', 'voice_tone', 'services_list', 'monitored_keywords'];
    other_fields TEXT[] := ARRAY['target_audience', 'signature_phrases', 'main_goal', 'brand_palette'];
    confirmed_fields TEXT[];
    score INT := 0;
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

    -- Avalia campos críticos (10 pontos cada, total 90)
    FOREACH field_name IN ARRAY critical_fields LOOP
        field_val := profile_data->field_name;
        
        -- Verifica se o campo está preenchido
        IF field_val IS NULL OR field_val = 'null'::jsonb THEN
            is_filled := false;
        ELSIF jsonb_typeof(field_val) = 'array' THEN
            is_filled := jsonb_array_length(field_val) > 0;
        ELSIF jsonb_typeof(field_val) = 'string' THEN
            is_filled := length(trim(field_val->>0)) > 0;
        ELSE
            is_filled := true;
        END IF;

        is_confirmed := field_name = ANY(confirmed_fields);

        -- Só ganha pontos se estiver preenchido E confirmado
        IF is_filled AND is_confirmed THEN
            score := score + 10;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
            is_adapted := false; -- Qualquer campo crítico não preenchido/confirmado quebra is_adapted
        END IF;
    END LOOP;

    -- Avalia campos secundários (2.5 pontos cada, total 10)
    FOREACH field_name IN ARRAY other_fields LOOP
        field_val := profile_data->field_name;
        
        IF field_val IS NULL OR field_val = 'null'::jsonb THEN
            is_filled := false;
        ELSIF field_name = 'brand_palette' THEN
            is_filled := (field_val->>'primary') IS NOT NULL;
        ELSIF jsonb_typeof(field_val) = 'array' THEN
            is_filled := jsonb_array_length(field_val) > 0;
        ELSIF jsonb_typeof(field_val) = 'string' THEN
            is_filled := length(trim(field_val->>0)) > 0;
        ELSE
            is_filled := true;
        END IF;

        IF is_filled THEN
            score := score + 2.5;
        ELSE
            pending_fields := array_append(pending_fields, field_name);
        END IF;
    END LOOP;

    -- Perfil de Bootstrap recém criado nunca é adaptado
    IF (profile_data->>'profile_source' = 'bootstrap' AND profile_data->>'profile_status' = 'pending_review') THEN
        is_adapted := false;
    END IF;

    RETURN jsonb_build_object(
        'completeness', LEAST(score, 100),
        'pending_fields', to_jsonb(pending_fields),
        'is_adapted', is_adapted
    );
END;
$$;

-- Atualiza a RPC para garantir que confirmed_fields seja sanitizado antes do upsert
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

    -- Sanitiza confirmed_fields: Remove campos que não possuem valores no merged_profile
    FOR field_name IN SELECT jsonb_array_elements_text(COALESCE(merged_profile->'confirmed_fields', '[]'::jsonb)) LOOP
        field_val := merged_profile->field_name;
        
        IF field_val IS NOT NULL AND field_val <> 'null'::jsonb THEN
            IF jsonb_typeof(field_val) = 'array' THEN
                is_filled := jsonb_array_length(field_val) > 0;
            ELSIF jsonb_typeof(field_val) = 'string' THEN
                is_filled := length(trim(field_val->>0)) > 0;
            ELSE
                is_filled := true;
            END IF;
            
            IF is_filled THEN
                sanitized_confirmed_fields := array_append(sanitized_confirmed_fields, field_name);
            END IF;
        END IF;
    END LOOP;
    
    -- Atualiza merged_profile com campos confirmados sanitizados
    merged_profile := merged_profile || jsonb_build_object('confirmed_fields', to_jsonb(sanitized_confirmed_fields));
    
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
        updated_at = EXCLUDED.updated_at;

    RETURN final_data;
END;
$function$;
