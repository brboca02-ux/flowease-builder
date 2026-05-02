ALTER TABLE public.signal_diagnosis_logs 
ADD COLUMN matched_terms TEXT[],
ADD COLUMN semantic_score NUMERIC DEFAULT 0,
ADD COLUMN context_reliability TEXT DEFAULT 'high';

COMMENT ON COLUMN public.signal_diagnosis_logs.matched_terms IS 'Lista de palavras-chave que dispararam o sinal';
COMMENT ON COLUMN public.signal_diagnosis_logs.semantic_score IS 'Pontuação de cobertura semântica no momento do diagnóstico';
COMMENT ON COLUMN public.signal_diagnosis_logs.context_reliability IS 'Nível de confiança baseado na cobertura do nicho (high, low)';