-- 1. Create audit log table
CREATE TABLE IF NOT EXISTS public.profile_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id),
    changed_by UUID REFERENCES auth.users(id),
    action TEXT NOT NULL,
    payload_received JSONB,
    fields_changed TEXT[] DEFAULT ARRAY[]::TEXT[],
    final_completeness INT,
    status TEXT NOT NULL,
    error_message TEXT,
    created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable RLS on audit logs
ALTER TABLE public.profile_audit_logs ENABLE ROW LEVEL SECURITY;

-- Only users can view their own audit logs
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view their own audit logs' AND tablename = 'profile_audit_logs') THEN
        CREATE POLICY "Users can view their own audit logs" ON public.profile_audit_logs
            FOR SELECT USING (auth.uid() = user_id);
    END IF;
END $$;

-- 2. Set search_path for public functions to fix linter issues
ALTER FUNCTION public.calculate_profile_metrics(jsonb) SET search_path TO 'public';
ALTER FUNCTION public.calculate_draft_confidence() SET search_path TO 'public';
ALTER FUNCTION public.calculate_field_confidence(text, text, text, boolean, timestamptz) SET search_path TO 'public';
ALTER FUNCTION public.update_site_scan_updated_at() SET search_path TO 'public';
ALTER FUNCTION public.clean_old_trend_runs() SET search_path TO 'public';
ALTER FUNCTION public.cleanup_anonymous_data() SET search_path TO 'public';
ALTER FUNCTION public.handle_updated_at() SET search_path TO 'public';

-- 3. Update the main RPC with reinforced security and auditing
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
    restricted_fields TEXT[] := ARRAY['user_id', 'profile_completeness', 'pending_fields', 'is_adapted', 'profile_status', 'last_trends_reset_at', 'updated_at', 'created_at'];
    actual_changes TEXT[] := ARRAY[]::TEXT[];
    p_key TEXT;
    p_val JSONB;
BEGIN
    IF curr_user_id IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    -- 1. Security Bypass Check: Filter restricted fields from incoming patch
    FOR field_name IN SELECT UNNEST(restricted_fields) LOOP
        IF profile_patch ? field_name THEN
            profile_patch := profile_patch - field_name;
        END IF;
    END LOOP;

    -- 2. Fetch existing profile or initialize empty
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

    -- Track which fields are actually being changed for the audit log
    FOR p_key, p_val IN SELECT * FROM jsonb_each(profile_patch) LOOP
        IF existing_profile->p_key IS DISTINCT FROM p_val THEN
            actual_changes := array_append(actual_changes, p_key);
        END IF;
    END LOOP;

    -- 3. Merge patch safely
    merged_profile := existing_profile || profile_patch;

    -- 4. Sanitize confirmed_fields: only allow fields that have content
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
    
    merged_profile := merged_profile || jsonb_build_object('confirmed_fields', to_jsonb(sanitized_confirmed_fields));
    
    -- 5. Calculate metrics in backend (Source of Truth)
    metrics := public.calculate_profile_metrics(merged_profile);
    
    -- 6. Prepare final data with calculated fields
    final_data := merged_profile || jsonb_build_object(
        'profile_completeness', (metrics->>'completeness')::INT,
        'pending_fields', metrics->'pending_fields',
        'is_adapted', (metrics->>'is_adapted')::BOOLEAN,
        'profile_status', CASE WHEN (metrics->>'is_adapted')::BOOLEAN THEN 'active' ELSE 'pending_review' END,
        'updated_at', now()
    );

    -- 7. Perform UPSERT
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
        updated_at = EXCLUDED.updated_at;

    -- 8. Log successful update
    INSERT INTO public.profile_audit_logs (
        user_id, changed_by, action, payload_received, fields_changed, final_completeness, status
    ) VALUES (
        curr_user_id, curr_user_id, 'upsert', profile_patch, actual_changes, (final_data->>'profile_completeness')::INT, 'success'
    );

    RETURN final_data;
EXCEPTION WHEN OTHERS THEN
    -- Log failed attempt
    INSERT INTO public.profile_audit_logs (
        user_id, changed_by, action, payload_received, status, error_message
    ) VALUES (
        curr_user_id, curr_user_id, 'upsert', profile_patch, 'failure', SQLERRM
    );
    RAISE;
END;
$function$;

-- 4. Fix critical RLS vulnerabilities
DROP POLICY IF EXISTS "Permitir atualização de jobs" ON public.creative_jobs;
CREATE POLICY "Users can update their own creative jobs" ON public.creative_jobs
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Permitir atualização de lotes" ON public.creative_batches;
CREATE POLICY "Users can update their own creative batches" ON public.creative_batches
    FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Permitir inserção de jobs" ON public.creative_jobs;
CREATE POLICY "Users can insert their own creative jobs" ON public.creative_jobs
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Permitir inserção de logs" ON public.creative_job_logs;
CREATE POLICY "Users can insert their own job logs" ON public.creative_job_logs
    FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Permitir inserção de lotes" ON public.creative_batches;
CREATE POLICY "Users can insert their own creative batches" ON public.creative_batches
    FOR INSERT WITH CHECK (auth.uid() = user_id);
