-- Enable RLS on health table
ALTER TABLE public.ai_provider_health ENABLE ROW LEVEL SECURITY;

-- Allow users to see health status (needed for UI/Client decisions)
CREATE POLICY "Anyone can view provider health"
ON public.ai_provider_health
FOR SELECT
USING (true);

-- Fix security for claim_next_creative_job
ALTER FUNCTION public.claim_next_creative_job(UUID, INTEGER) SET search_path = public;

-- Fix security for update_provider_health
ALTER FUNCTION public.update_provider_health(TEXT, INTEGER, BOOLEAN) SET search_path = public;
