-- 1. Evoluir system_settings para incluir metadados de expiração
-- Já existe a tabela, vamos apenas garantir que os dados de expiração sejam tratados

-- 2. Atualizar a função de toggle para incluir expiração e motivo
CREATE OR REPLACE FUNCTION public.toggle_system_override_mode(p_active BOOLEAN, p_reason TEXT DEFAULT 'Manutenção temporária', p_hours INT DEFAULT 4)
RETURNS BOOLEAN AS $$
DECLARE
    v_expires_at TIMESTAMP WITH TIME ZONE;
BEGIN
    IF NOT public.is_admin() THEN RAISE EXCEPTION 'Acesso negado: Apenas administradores podem alterar configurações globais.'; END IF;
    
    v_expires_at := CASE WHEN p_active THEN now() + (p_hours || ' hours')::interval ELSE NULL END;
    
    UPDATE public.system_settings 
    SET value = jsonb_build_object(
        'active', p_active,
        'expires_at', v_expires_at,
        'reason', p_reason,
        'activated_by', auth.uid()
    ), 
    updated_at = now() 
    WHERE key = 'system_override_mode';
    
    INSERT INTO public.system_health_logs (module, check_type, status, message, user_id, metadata)
    VALUES (
        'system', 
        'override_mode', 
        CASE WHEN p_active THEN 'Warning' ELSE 'OK' END, 
        'Modo de sobreposição ' || CASE WHEN p_active THEN 'ATIVADO' ELSE 'DESATIVADO' END || ': ' || p_reason, 
        auth.uid(),
        jsonb_build_object('expires_at', v_expires_at, 'hours', p_hours)
    );
    
    RETURN p_active;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 3. Atualizar can_read_admin_data para validar expiração automática
CREATE OR REPLACE FUNCTION public.can_read_admin_data()
RETURNS BOOLEAN AS $$
DECLARE
    v_settings JSONB;
BEGIN
    -- Se for admin, acesso garantido
    IF public.is_admin() THEN RETURN true; END IF;

    SELECT value INTO v_settings FROM public.system_settings WHERE key = 'system_override_mode';
    
    -- Valida se está ativo e se não expirou
    IF (v_settings->>'active')::boolean = true AND (v_settings->>'expires_at')::timestamp with time zone > now() THEN
        RETURN true;
    END IF;

    RETURN false;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4. Garantir que ações críticas são estritamente is_admin()
-- Vamos revisar as RPCs existentes e garantir que usam is_admin() e não can_read_admin_data()

CREATE OR REPLACE FUNCTION public.audit_consistency()
RETURNS JSONB AS $$
DECLARE
  orphans_count INT;
  stuck_jobs_count INT;
  empty_batches_count INT;
  missing_outputs_count INT;
BEGIN
  -- SEGURANÇA MÁXIMA: Apenas admin real, independente do override
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Acesso negado: Ação crítica permitida apenas para administradores reais.';
  END IF;

  SELECT count(*) INTO orphans_count FROM public.creative_drafts WHERE pipeline_stage != 'draft' AND batch_id IS NULL;
  SELECT count(*) INTO stuck_jobs_count FROM public.creative_jobs WHERE status = 'processing' AND updated_at < now() - interval '1 hour';
  SELECT count(*) INTO empty_batches_count FROM public.creative_batches b WHERE NOT EXISTS (SELECT 1 FROM public.creative_jobs j WHERE j.batch_id = b.id);
  SELECT count(*) INTO missing_outputs_count FROM public.creative_drafts WHERE pipeline_stage = 'ready' AND (output_data IS NULL OR output_data = '{}'::jsonb);

  RETURN jsonb_build_object(
    'orphans', orphans_count,
    'stuck_jobs', stuck_jobs_count,
    'empty_batches', empty_batches_count,
    'missing_outputs', missing_outputs_count,
    'timestamp', now()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
