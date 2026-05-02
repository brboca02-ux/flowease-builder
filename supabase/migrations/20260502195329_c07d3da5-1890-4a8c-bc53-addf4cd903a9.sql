-- Create audit log table
CREATE TABLE IF NOT EXISTS public.profile_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    field_name TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    old_source TEXT,
    new_source TEXT,
    changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Enable RLS on audit log
ALTER TABLE public.profile_audit_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own audit logs"
ON public.profile_audit_log FOR SELECT
USING (auth.uid() = user_id);

-- Add field_suggestions to user_content_profile
ALTER TABLE public.user_content_profile 
ADD COLUMN IF NOT EXISTS field_suggestions JSONB DEFAULT '{}'::jsonb;

-- Function to handle reset and auditing
CREATE OR REPLACE FUNCTION public.handle_profile_updates()
RETURNS TRIGGER AS $$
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
        -- Check if value changed
        EXECUTE format('SELECT ($1).%I, ($2).%I', field_item, field_item) 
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

-- Trigger for profile updates
DROP TRIGGER IF EXISTS tr_profile_updates ON public.user_content_profile;
CREATE TRIGGER tr_profile_updates
BEFORE UPDATE ON public.user_content_profile
FOR EACH ROW
EXECUTE FUNCTION public.handle_profile_updates();
