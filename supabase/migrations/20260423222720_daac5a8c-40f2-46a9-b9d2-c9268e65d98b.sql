-- 1. Criar schema interno (privado) e função que devolve o secret do vault
create schema if not exists internal;

-- 2. Inserir secret aleatório no vault (idempotente — só insere se não existir)
do $$
declare
  _exists boolean;
begin
  select exists(select 1 from vault.secrets where name = 'internal_hook_secret') into _exists;
  if not _exists then
    perform vault.create_secret(
      encode(gen_random_bytes(32), 'hex'),
      'internal_hook_secret',
      'Shared secret used by pg_cron to authenticate to /api/public/hooks/* internal endpoints'
    );
  end if;
end $$;

-- 3. Função SECURITY DEFINER que lê o secret. Chamada apenas pelo cron (postgres role).
create or replace function internal.get_hook_secret()
returns text
language sql
security definer
set search_path = vault, public
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'internal_hook_secret' limit 1;
$$;

revoke all on function internal.get_hook_secret() from public, anon, authenticated;
grant execute on function internal.get_hook_secret() to postgres;

-- 4. Reagendar jobs para enviar X-Internal-Secret
select cron.unschedule('auto-pilot-tick-hourly');
select cron.schedule(
  'auto-pilot-tick-hourly',
  '0 * * * *',
  $job$
    select net.http_post(
      url := 'https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app/api/public/hooks/auto-pilot-tick',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Internal-Secret', internal.get_hook_secret()
      ),
      body := '{}'::jsonb
    ) as request_id;
  $job$
);

select cron.unschedule('publish-due-posts-1min');
select cron.schedule(
  'publish-due-posts-1min',
  '* * * * *',
  $job$
    select net.http_post(
      url := 'https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app/api/public/hooks/publish-due-posts',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Internal-Secret', internal.get_hook_secret()
      ),
      body := '{}'::jsonb
    ) as request_id;
  $job$
);

select cron.unschedule('webhook-heartbeat-daily');
select cron.schedule(
  'webhook-heartbeat-daily',
  '0 8 * * *',
  $job$
    select net.http_post(
      url := 'https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app/api/public/hooks/make-heartbeat',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Internal-Secret', internal.get_hook_secret()
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 15000
    ) as request_id;
  $job$
);
