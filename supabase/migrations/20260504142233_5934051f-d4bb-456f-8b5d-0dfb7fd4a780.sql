
-- Controle de fontes individuais
ALTER TABLE public.trend_source_quotas ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;

-- Configurações globais de automação
CREATE TABLE IF NOT EXISTS public.trend_automation_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT UNIQUE NOT NULL,
  value JSONB NOT NULL,
  description TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Configurações padrão
INSERT INTO public.trend_automation_settings (key, value, description)
VALUES 
  ('global_capture_active', 'true', 'Controle mestre da captura semanal'),
  ('capture_frequency_days', '7', 'Frequência de captura em dias'),
  ('sla_thresholds', '{"max_duration_ms": 60000, "min_quality_score": 60, "max_failure_rate": 0.3}', 'Limiares de SLA para alertas')
ON CONFLICT (key) DO NOTHING;

-- Tabela de Alertas e Incidentes
CREATE TABLE IF NOT EXISTS public.trend_automation_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id UUID REFERENCES public.trend_automation_runs(id),
  severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  type TEXT NOT NULL, -- 'quota_limit', 'source_failure', 'slow_execution', 'low_quality'
  message TEXT NOT NULL,
  metadata JSONB,
  resolved BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Matriz de Qualidade (Série Temporal)
CREATE TABLE IF NOT EXISTS public.trend_quality_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id UUID REFERENCES public.trend_automation_runs(id),
  niche TEXT NOT NULL,
  quality_score NUMERIC NOT NULL,
  semantic_coverage NUMERIC,
  noise_ratio NUMERIC, -- blocked / total
  avg_semantic_score NUMERIC,
  avg_match_score NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.trend_automation_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trend_automation_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trend_quality_metrics ENABLE ROW LEVEL SECURITY;

-- Políticas de acesso (Leitura pública para o app, escrita restrita)
CREATE POLICY "Qualquer pessoa autenticada pode ler configurações" ON public.trend_automation_settings FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Qualquer pessoa autenticada pode ler alertas" ON public.trend_automation_alerts FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY "Qualquer pessoa autenticada pode ler métricas de qualidade" ON public.trend_quality_metrics FOR SELECT USING (auth.role() = 'authenticated');

-- Funções de Gatilho para updated_at
CREATE TRIGGER update_trend_automation_settings_updated_at BEFORE UPDATE ON public.trend_automation_settings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
