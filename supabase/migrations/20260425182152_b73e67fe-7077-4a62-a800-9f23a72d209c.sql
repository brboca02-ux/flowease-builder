-- 1. Fix search paths
ALTER FUNCTION public.claim_creative_jobs(UUID, INTEGER) SET search_path = public;
ALTER FUNCTION public.reconcile_creative_state() SET search_path = public;
ALTER FUNCTION public.snapshot_draft_version() SET search_path = public;
ALTER FUNCTION public.audit_and_reconcile_drafts() SET search_path = public;
ALTER FUNCTION public.rollback_draft_version(UUID) SET search_path = public;

-- 2. Fix permissões de logs (garantindo que user_id seja validado)
DROP POLICY IF EXISTS "Users can view their own health logs" ON public.system_health_logs;
CREATE POLICY "Users can view their own health logs" ON public.system_health_logs FOR SELECT USING (auth.uid() = user_id);

-- 3. Trigger para logar execuções de workers no backend
CREATE OR REPLACE FUNCTION public.log_system_event(
    p_module TEXT,
    p_stage TEXT,
    p_event_type TEXT,
    p_message TEXT,
    p_metadata JSONB DEFAULT '{}'::jsonb
) RETURNS VOID AS $$
BEGIN
    INSERT INTO public.system_health_logs (user_id, module, stage, event_type, message, metadata)
    VALUES (auth.uid(), p_module, p_stage, p_event_type, p_message, p_metadata);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
