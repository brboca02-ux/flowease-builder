-- Ensure site_scan_cache is unique per user and domain
ALTER TABLE public.site_scan_cache ADD CONSTRAINT site_scan_cache_user_id_domain_key UNIQUE (user_id, domain);

-- Ensure user_credentials (like webhooks) are unique per user, provider and label
ALTER TABLE public.user_credentials ADD CONSTRAINT user_credentials_user_id_provider_label_key UNIQUE (user_id, provider, label);
