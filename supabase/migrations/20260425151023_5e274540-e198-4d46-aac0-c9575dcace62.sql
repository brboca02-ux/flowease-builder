-- Tabelas para o sistema de geração de criativos

-- 1. creative_batches
CREATE TABLE IF NOT EXISTS public.creative_batches (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    prompt TEXT NOT NULL,
    reference_image_url TEXT,
    count INTEGER NOT NULL DEFAULT 1,
    total_jobs INTEGER NOT NULL DEFAULT 1,
    completed_jobs INTEGER NOT NULL DEFAULT 0,
    failed_jobs INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, processing, completed, failed
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 2. creative_jobs
CREATE TABLE IF NOT EXISTS public.creative_jobs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    batch_id UUID REFERENCES public.creative_batches(id) ON DELETE CASCADE,
    prompt TEXT NOT NULL,
    reference_image_url TEXT,
    variation TEXT,
    status TEXT NOT NULL DEFAULT 'pending', -- pending, processing, completed, retry, failed
    image_url TEXT,
    provider TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    error_message TEXT,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 3. creative_job_logs
CREATE TABLE IF NOT EXISTS public.creative_job_logs (
    id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
    job_id UUID REFERENCES public.creative_jobs(id) ON DELETE CASCADE,
    provider TEXT,
    status TEXT NOT NULL,
    message TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.creative_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creative_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.creative_job_logs ENABLE ROW LEVEL SECURITY;

-- Políticas simples (considerando que o app usa auth)
CREATE POLICY "Permitir leitura de lotes" ON public.creative_batches FOR SELECT USING (true);
CREATE POLICY "Permitir inserção de lotes" ON public.creative_batches FOR INSERT WITH CHECK (true);
CREATE POLICY "Permitir atualização de lotes" ON public.creative_batches FOR UPDATE USING (true);

CREATE POLICY "Permitir leitura de jobs" ON public.creative_jobs FOR SELECT USING (true);
CREATE POLICY "Permitir inserção de jobs" ON public.creative_jobs FOR INSERT WITH CHECK (true);
CREATE POLICY "Permitir atualização de jobs" ON public.creative_jobs FOR UPDATE USING (true);

CREATE POLICY "Permitir leitura de logs" ON public.creative_job_logs FOR SELECT USING (true);
CREATE POLICY "Permitir inserção de logs" ON public.creative_job_logs FOR INSERT WITH CHECK (true);

-- Trigger para updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_creative_batches_updated_at BEFORE UPDATE ON public.creative_batches FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
CREATE TRIGGER tr_creative_jobs_updated_at BEFORE UPDATE ON public.creative_jobs FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
