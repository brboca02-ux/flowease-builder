do $$
begin
  perform cron.unschedule('creative-jobs-resumer');
exception when others then
  null;
end $$;

select cron.schedule(
  'creative-jobs-resumer',
  '*/2 * * * *',
  $job$
    select net.http_post(
      url := 'https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app/api/public/hooks/resume-stuck-jobs',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'X-Internal-Secret', internal.get_hook_secret()
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 15000
    ) as request_id;
  $job$
);