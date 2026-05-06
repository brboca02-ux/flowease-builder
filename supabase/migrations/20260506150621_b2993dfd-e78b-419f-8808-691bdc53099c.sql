INSERT INTO public.ai_provider_health (provider_name, status)
VALUES ('lovable', 'active')
ON CONFLICT (provider_name) DO UPDATE SET status = 'active', error_count = 0, cooldown_until = NULL;
