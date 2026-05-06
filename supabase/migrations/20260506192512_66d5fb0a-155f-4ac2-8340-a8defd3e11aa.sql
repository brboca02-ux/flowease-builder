-- Tabela de contadores de uso de IA
CREATE TABLE public.ai_usage_counters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    usage_date DATE NOT NULL DEFAULT CURRENT_DATE,
    requests_count INTEGER DEFAULT 0,
    success_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    last_error TEXT,
    estimated_limit INTEGER DEFAULT 10, -- Limite diário padrão conservador
    reset_at TIMESTAMP WITH TIME ZONE DEFAULT (CURRENT_DATE + interval '1 day'),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    UNIQUE(user_id, provider, model, usage_date)
);

-- Enable RLS
ALTER TABLE public.ai_usage_counters ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Users can view their own usage"
ON public.ai_usage_counters FOR SELECT
USING (auth.uid() = user_id);

-- Função para registrar uso
CREATE OR REPLACE FUNCTION public.track_ai_usage(
    p_provider TEXT,
    p_model TEXT,
    p_success BOOLEAN,
    p_error_msg TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_today DATE := CURRENT_DATE;
BEGIN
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
        -- Auto-ajuste de limite se detectar 429 (Too Many Requests)
        estimated_limit = CASE 
            WHEN p_error_msg ILIKE '%429%' OR p_error_msg ILIKE '%rate limit%' 
            THEN LEAST(ai_usage_counters.estimated_limit, ai_usage_counters.success_count)
            ELSE ai_usage_counters.estimated_limit
        END;
END;
$$;

-- Trigger para atualizar updated_at
CREATE TRIGGER update_ai_usage_updated_at
BEFORE UPDATE ON public.ai_usage_counters
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();