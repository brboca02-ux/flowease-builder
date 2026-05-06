-- Redefine track_ai_usage to support service role calls (where auth.uid() is null)
CREATE OR REPLACE FUNCTION public.track_ai_usage(
    p_provider TEXT,
    p_model TEXT,
    p_success BOOLEAN,
    p_error_msg TEXT DEFAULT NULL,
    p_user_id UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := COALESCE(p_user_id, auth.uid());
    v_today DATE := CURRENT_DATE;
BEGIN
    -- Se não houver user_id (nem passado nem via auth), não registramos (pode ser um worker genérico sem contexto)
    IF v_user_id IS NULL THEN
        RETURN;
    END IF;

    INSERT INTO public.ai_usage_counters (
        user_id, provider, model, usage_date, 
        requests_count, 
        success_count, 
        failed_count, 
        last_error
    )
    VALUES (
        v_user_id, p_provider, p_model, v_today,
        1,
        CASE WHEN p_success THEN 1 ELSE 0 END,
        CASE WHEN p_success THEN 0 ELSE 1 END,
        p_error_msg
    )
    ON CONFLICT (user_id, provider, model, usage_date)
    DO UPDATE SET
        requests_count = ai_usage_counters.requests_count + 1,
        success_count = ai_usage_counters.success_count + (CASE WHEN p_success THEN 1 ELSE 0 END),
        failed_count = ai_usage_counters.failed_count + (CASE WHEN p_success THEN 0 ELSE 1 END),
        last_error = COALESCE(p_error_msg, ai_usage_counters.last_error),
        updated_at = now(),
        estimated_limit = CASE 
            WHEN p_error_msg ILIKE '%429%' OR p_error_msg ILIKE '%rate limit%' 
            THEN LEAST(ai_usage_counters.estimated_limit, ai_usage_counters.success_count)
            ELSE ai_usage_counters.estimated_limit
        END;
END;
$$;