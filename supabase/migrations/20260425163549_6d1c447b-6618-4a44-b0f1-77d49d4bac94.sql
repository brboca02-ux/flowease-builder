-- 1. AI Provider Health & Circuit Breaker
CREATE TABLE IF NOT EXISTS public.ai_provider_health (
    provider_name TEXT PRIMARY KEY,
    status TEXT NOT NULL DEFAULT 'healthy', -- 'healthy', 'degraded', 'circuit_broken'
    last_error_code INTEGER,
    last_error_at TIMESTAMP WITH TIME ZONE,
    error_count INTEGER DEFAULT 0,
    cooldown_until TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- Initialize default provider
INSERT INTO public.ai_provider_health (provider_name) 
VALUES ('lovable-ai-gateway') 
ON CONFLICT DO NOTHING;

-- 2. Enhance human_review_items with Job Queue fields
ALTER TABLE public.human_review_items 
ADD COLUMN IF NOT EXISTS processing_status TEXT DEFAULT 'idle', -- 'idle', 'processing', 'completed', 'failed'
ADD COLUMN IF NOT EXISTS processing_started_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS processing_worker_id UUID,
ADD COLUMN IF NOT EXISTS idempotency_key UUID DEFAULT gen_random_uuid(),
ADD COLUMN IF NOT EXISTS last_job_error TEXT;

-- 3. RPC: claim_next_creative_job (Atomic Claiming)
CREATE OR REPLACE FUNCTION public.claim_next_creative_job(
    worker_id UUID,
    timeout_seconds INTEGER DEFAULT 60
)
RETURNS SETOF public.human_review_items
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    claimed_item_id UUID;
BEGIN
    -- Try to find an idle job or a stale job
    UPDATE public.human_review_items
    SET 
        processing_status = 'processing',
        processing_started_at = now(),
        processing_worker_id = worker_id
    WHERE id = (
        SELECT id 
        FROM public.human_review_items
        WHERE (processing_status = 'idle' OR (processing_status = 'processing' AND processing_started_at < now() - (timeout_seconds || ' seconds')::interval))
        AND lifecycle NOT IN ('aprovado', 'agendado', 'rejeitado')
        ORDER BY created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
    )
    RETURNING id INTO claimed_item_id;

    IF claimed_item_id IS NOT NULL THEN
        RETURN QUERY SELECT * FROM public.human_review_items WHERE id = claimed_item_id;
    END IF;
END;
$$;

-- 4. RPC: update_provider_health (Internal health tracking)
CREATE OR REPLACE FUNCTION public.update_provider_health(
    p_name TEXT,
    p_status_code INTEGER,
    p_is_error BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_is_error THEN
        UPDATE public.ai_provider_health
        SET 
            status = CASE 
                WHEN p_status_code = 429 THEN 'degraded'
                WHEN p_status_code = 402 THEN 'circuit_broken'
                ELSE status
            END,
            last_error_code = p_status_code,
            last_error_at = now(),
            error_count = error_count + 1,
            cooldown_until = CASE 
                WHEN p_status_code = 429 THEN now() + interval '1 minute'
                WHEN p_status_code = 402 THEN now() + interval '30 minutes'
                ELSE now() + interval '30 seconds'
            END
        WHERE provider_name = p_name;
    ELSE
        UPDATE public.ai_provider_health
        SET 
            status = 'healthy',
            error_count = 0,
            last_error_code = NULL,
            cooldown_until = NULL
        WHERE provider_name = p_name;
    END IF;
END;
$$;
