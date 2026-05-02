-- Function to calculate field confidence
CREATE OR REPLACE FUNCTION public.calculate_field_confidence(
    field_name TEXT,
    val TEXT,
    source TEXT,
    is_confirmed BOOLEAN,
    last_updated_at TIMESTAMP WITH TIME ZONE
) RETURNS TEXT AS $$
DECLARE
    confidence TEXT := 'low';
BEGIN
    -- If empty, confidence is always low
    IF val IS NULL OR trim(val) = '' THEN
        RETURN 'low';
    END IF;

    -- Confirmed by user is always high confidence
    IF is_confirmed THEN
        RETURN 'high';
    END IF;

    -- Source based initial confidence
    IF source = 'user_input' THEN
        confidence := 'high';
    ELSIF source = 'site_import' THEN
        confidence := 'medium';
    ELSIF source = 'inferred' THEN
        -- Heuristics for inferred quality
        IF length(val) > 10 THEN
            confidence := 'medium';
        ELSE
            confidence := 'low';
        END IF;
    ELSE
        confidence := 'low';
    END IF;

    -- Decay confidence if data is very old (e.g. > 30 days)
    IF last_updated_at < (now() - interval '30 days') THEN
        IF confidence = 'high' THEN confidence := 'medium';
        ELSIF confidence = 'medium' THEN confidence := 'low';
        END IF;
    END IF;

    RETURN confidence;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Update trigger function to use the new confidence logic
CREATE OR REPLACE FUNCTION public.handle_profile_updates()
RETURNS TRIGGER AS $$
DECLARE
    field_item TEXT;
    critical_fields TEXT[] := ARRAY['company_name', 'niche', 'core_offer', 'site_url', 'primary_cta', 'communication_tone', 'voice_tone', 'short_description'];
    changed BOOLEAN := false;
    old_val TEXT;
    new_val TEXT;
    old_meta JSONB;
    new_meta JSONB;
    current_confirmed TEXT[];
    current_metadata JSONB;
    field_confidence TEXT;
    meta_source TEXT;
BEGIN
    current_confirmed := NEW.confirmed_fields;
    current_metadata := NEW.fields_metadata;

    -- Sync tone fields
    IF (OLD.communication_tone IS DISTINCT FROM NEW.communication_tone) THEN
        NEW.voice_tone := NEW.communication_tone;
    ELSIF (OLD.voice_tone IS DISTINCT FROM NEW.voice_tone) THEN
        NEW.communication_tone := NEW.voice_tone;
    END IF;

    FOREACH field_item IN ARRAY critical_fields
    LOOP
        -- Check if value changed
        EXECUTE format('SELECT ($1).%I, ($2).%I', field_item, field_item) 
        USING OLD, NEW INTO old_val, new_val;

        IF (old_val IS DISTINCT FROM new_val) THEN
            -- Reset confirmation for this field
            current_confirmed := array_remove(current_confirmed, field_item);
            
            -- Also remove the "other" tone if one changed
            IF field_item = 'communication_tone' THEN current_confirmed := array_remove(current_confirmed, 'voice_tone'); END IF;
            IF field_item = 'voice_tone' THEN current_confirmed := array_remove(current_confirmed, 'communication_tone'); END IF;
            
            changed := true;

            -- Log to audit
            old_meta := OLD.fields_metadata->field_item;
            new_meta := NEW.fields_metadata->field_item;
            meta_source := new_meta->>'source';
            
            IF meta_source IS NULL THEN
                meta_source := NEW.profile_source;
            END IF;

            INSERT INTO public.profile_audit_log (
                user_id, field_name, old_value, new_value, 
                old_source, new_source, changed_by
            ) VALUES (
                NEW.user_id, 
                field_item, 
                old_val, 
                new_val, 
                COALESCE(old_meta->>'source', OLD.profile_source), 
                meta_source, 
                auth.uid()
            );
        END IF;

        -- Update confidence in metadata for all fields
        new_meta := current_metadata->field_item;
        field_confidence := public.calculate_field_confidence(
            field_item,
            new_val,
            COALESCE(new_meta->>'source', NEW.profile_source),
            field_item = ANY(current_confirmed),
            COALESCE((new_meta->>'last_updated_at')::timestamp with time zone, NEW.updated_at)
        );

        current_metadata := jsonb_set(
            current_metadata, 
            ARRAY[field_item], 
            COALESCE(new_meta, '{}'::jsonb) || jsonb_build_object(
                'confidence', field_confidence,
                'last_updated_at', COALESCE(new_meta->'last_updated_at', to_jsonb(now()))
            )
        );
    END LOOP;

    -- If any critical field changed, update status
    IF changed THEN
        NEW.confirmed_fields := current_confirmed;
        NEW.is_adapted := false;
        NEW.profile_status := 'pending_review';
    END IF;

    NEW.fields_metadata := current_metadata;
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
