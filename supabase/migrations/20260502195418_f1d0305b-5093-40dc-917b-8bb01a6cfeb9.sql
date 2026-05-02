-- Update the trigger function to handle both tone fields and sync them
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
BEGIN
    current_confirmed := NEW.confirmed_fields;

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

    -- If any critical field changed, update status
    IF changed THEN
        NEW.confirmed_fields := current_confirmed;
        NEW.is_adapted := false;
        NEW.profile_status := 'pending_review';
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
