-- Limpar para reinicializar com o esquema correto se necessário
-- (Assumindo que provider_name é a chave única/primária baseada no erro anterior)

INSERT INTO public.ai_provider_health (provider_name, status)
VALUES 
    ('openai', 'active'),
    ('stability', 'active'),
    ('replicate', 'active')
ON CONFLICT (provider_name) DO UPDATE SET status = 'active', error_count = 0, cooldown_until = NULL;
