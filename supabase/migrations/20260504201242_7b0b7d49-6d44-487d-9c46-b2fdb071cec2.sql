CREATE OR REPLACE FUNCTION public.calculate_profile_metrics(profile_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
 DECLARE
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
     -- Extrai campos confirmados
     SELECT ARRAY_AGG(x) INTO confirmed_fields FROM jsonb_array_elements_text(COALESCE(profile_data->'confirmed_fields', '[]'::jsonb)) x;
     IF confirmed_fields IS NULL THEN confirmed_fields := ARRAY[]::TEXT[]; END IF;

     -- Avalia campos críticos (Total 70 pontos)
     FOREACH field_name IN ARRAY critical_fields LOOP
         field_val := profile_data->field_name;
         
         -- voice_tone -> communication_tone map
         IF field_name = 'voice_tone' THEN field_name := 'communication_tone'; END IF;

         IF field_val IS NULL OR field_val = 'null'::jsonb THEN
             is_filled := false;
         ELSIF jsonb_typeof(field_val) = 'array' THEN
             is_filled := jsonb_array_length(field_val) > 0; -- Listas vazias NÃO são consideradas preenchidas
         ELSIF jsonb_typeof(field_val) = 'string' THEN
             is_filled := length(trim(field_val->>0)) > 0;
         ELSE
             is_filled := true;
         END IF;

         is_confirmed := field_name = ANY(confirmed_fields);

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
             score := score + 5.0;
         ELSE
             pending_fields := array_append(pending_fields, field_name);
         END IF;
     END LOOP;

     RETURN jsonb_build_object(
         'completeness', LEAST(ROUND(score::numeric), 100),
         'pending_fields', to_jsonb(pending_fields),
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
    sanitized_confirmed_fields TEXT[] := ARRAY[]::TEXT[];
    field_name TEXT;
    field_val JSONB;
    is_filled BOOLEAN;
    actual_changes TEXT[] := ARRAY[]::TEXT[];
    p_key TEXT;
    p_val JSONB;
    validation_errors JSONB := '[]'::jsonb;
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'primary_cta', 'communication_tone', 'services_list', 'monitored_keywords'];
BEGIN
    IF curr_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- Normalização voice_tone
    IF profile_patch ? 'voice_tone' THEN
        profile_patch := profile_patch || jsonb_build_object('communication_tone', profile_patch->'voice_tone');
        profile_patch := profile_patch - 'voice_tone';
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

    -- Sanitize confirmed_fields e Validação
    FOR field_name IN SELECT jsonb_array_elements_text(COALESCE(merged_profile->'confirmed_fields', '[]'::jsonb)) LOOP
        field_val := merged_profile->field_name;
        
        -- voice_tone bypass
        IF field_name = 'voice_tone' THEN field_name := 'communication_tone'; END IF;

        IF field_val IS NOT NULL AND field_val <> 'null'::jsonb THEN
            IF jsonb_typeof(field_val) = 'array' THEN
                is_filled := jsonb_array_length(field_val) > 0;
            ELSIF jsonb_typeof(field_val) = 'string' THEN
                is_filled := length(trim(field_val->>0)) > 0;
            ELSE
                is_filled := true;
            END IF;
            
            IF is_filled THEN
                IF NOT (field_name = ANY(sanitized_confirmed_fields)) THEN
                    sanitized_confirmed_fields := array_append(sanitized_confirmed_fields, field_name);
                END IF;
            ELSIF field_name = ANY(critical_fields) THEN
                -- Campo crítico confirmado mas vazio é um erro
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

    -- UPSERT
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
        COALESCE(final_data->>'communication_tone', final_data->>'voice_tone'),
        COALESCE(final_data->>'communication_tone', final_data->>'voice_tone'),
        final_data->>'target_audience',
        final_data->'brand_palette',
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'signature_phrases', '[]'::jsonb))),
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'forbidden_topics', '[]'::jsonb))),
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'monitored_keywords', '[]'::jsonb))),
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'excluded_keywords', '[]'::jsonb))),
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'preferred_sources', '[]'::jsonb))),
        final_data->>'market_focus',
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'competitor_terms', '[]'::jsonb))),
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'services_list', '[]'::jsonb))),
        sanitized_confirmed_fields,
        COALESCE(final_data->'fields_metadata', '{}'::jsonb),
        (final_data->>'profile_completeness')::INT,
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(final_data->'pending_fields', '[]'::jsonb))),
        (final_data->>'is_adapted')::BOOLEAN,
        final_data->>'profile_status',
        (final_data->>'last_trends_reset_at')::TIMESTAMPTZ,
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
        updated_at = EXCLUDED.updated_at;

    -- Audit Log
    IF array_length(actual_changes, 1) > 0 THEN
        INSERT INTO public.profile_audit_log (user_id, changed_fields, context)
        VALUES (curr_user_id, actual_changes, jsonb_build_object('rpc', 'validate_and_upsert', 'is_adapted', (final_data->>'is_adapted')::BOOLEAN));
    END IF;

    RETURN final_data || jsonb_build_object('success', true);
END;
$function$;