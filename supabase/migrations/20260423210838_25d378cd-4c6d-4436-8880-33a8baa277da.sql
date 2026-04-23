-- =========================================================
-- 1) creative_drafts — bases reaproveitáveis (substitui sessionStorage)
-- =========================================================
create table public.creative_drafts (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null,
  source_post_id      uuid references public.instagram_posts(id) on delete set null,
  origin_screen       text not null check (origin_screen in ('rascunho','aprovacao','tendencia','manual','autopilot')),
  product_info        text not null,
  base_prompt         text not null default '',
  reference_image_url text,
  variations          text[] not null default '{}',
  count               smallint not null default 12 check (count between 1 and 48),
  status              text not null default 'ready' check (status in ('ready','consumed','expired','archived')),
  consumed_at         timestamptz,
  consumed_by_job     uuid,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index idx_creative_drafts_user_status_updated
  on public.creative_drafts (user_id, status, updated_at desc);

alter table public.creative_drafts enable row level security;

create policy "drafts select own" on public.creative_drafts
  for select using (auth.uid() = user_id);
create policy "drafts insert own" on public.creative_drafts
  for insert with check (auth.uid() = user_id);
create policy "drafts update own" on public.creative_drafts
  for update using (auth.uid() = user_id);
create policy "drafts delete own" on public.creative_drafts
  for delete using (auth.uid() = user_id);

create trigger set_updated_at_creative_drafts
  before update on public.creative_drafts
  for each row execute function public.set_updated_at();

-- =========================================================
-- 2) creative_jobs — orquestração persistida (substitui chamadas voláteis)
-- =========================================================
create table public.creative_jobs (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null,
  draft_id        uuid references public.creative_drafts(id) on delete set null,
  idempotency_key text not null,
  status          text not null default 'queued'
    check (status in ('queued','processing','partial_success','completed','failed','cancelled')),
  total           smallint not null,
  done            smallint not null default 0,
  failed          smallint not null default 0,
  prompt_version  text not null default 'v2',
  layout_spec     jsonb not null default '{}'::jsonb,
  error_code      text,
  error_message   text,
  started_at      timestamptz,
  finished_at     timestamptz,
  last_heartbeat_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (user_id, idempotency_key)
);

create index idx_creative_jobs_user_status_created
  on public.creative_jobs (user_id, status, created_at desc);
create index idx_creative_jobs_processing_heartbeat
  on public.creative_jobs (status, last_heartbeat_at)
  where status = 'processing';

alter table public.creative_jobs enable row level security;

create policy "jobs select own" on public.creative_jobs
  for select using (auth.uid() = user_id);
create policy "jobs insert own" on public.creative_jobs
  for insert with check (auth.uid() = user_id);
create policy "jobs update own" on public.creative_jobs
  for update using (auth.uid() = user_id);
create policy "jobs delete own" on public.creative_jobs
  for delete using (auth.uid() = user_id);

create trigger set_updated_at_creative_jobs
  before update on public.creative_jobs
  for each row execute function public.set_updated_at();

-- =========================================================
-- 3) creative_job_items — itens individuais do lote (1 por slot)
-- =========================================================
create table public.creative_job_items (
  id            uuid primary key default gen_random_uuid(),
  job_id        uuid not null references public.creative_jobs(id) on delete cascade,
  user_id       uuid not null,
  slot_index    smallint not null,
  variation     text,
  prompt        text not null,
  status        text not null default 'queued'
    check (status in ('queued','processing','done','error','skipped')),
  attempts      smallint not null default 0,
  image_url     text,
  error_code    text,
  error_message text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (job_id, slot_index)
);

create index idx_creative_job_items_job
  on public.creative_job_items (job_id, slot_index);
create index idx_creative_job_items_user_status
  on public.creative_job_items (user_id, status);

alter table public.creative_job_items enable row level security;

create policy "items select own" on public.creative_job_items
  for select using (auth.uid() = user_id);
create policy "items insert own" on public.creative_job_items
  for insert with check (auth.uid() = user_id);
create policy "items update own" on public.creative_job_items
  for update using (auth.uid() = user_id);
create policy "items delete own" on public.creative_job_items
  for delete using (auth.uid() = user_id);

create trigger set_updated_at_creative_job_items
  before update on public.creative_job_items
  for each row execute function public.set_updated_at();

-- =========================================================
-- 4) creative_job_logs — trilha de auditoria e analytics
-- =========================================================
create table public.creative_job_logs (
  id         uuid primary key default gen_random_uuid(),
  job_id     uuid references public.creative_jobs(id) on delete cascade,
  draft_id   uuid references public.creative_drafts(id) on delete cascade,
  user_id    uuid not null,
  event      text not null,
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_creative_job_logs_user_created
  on public.creative_job_logs (user_id, created_at desc);
create index idx_creative_job_logs_job
  on public.creative_job_logs (job_id, created_at desc);

alter table public.creative_job_logs enable row level security;

create policy "logs select own" on public.creative_job_logs
  for select using (auth.uid() = user_id);
create policy "logs insert own" on public.creative_job_logs
  for insert with check (auth.uid() = user_id);

-- =========================================================
-- 5) Trigger: ao mudar job para processing, marca draft como consumed
-- =========================================================
create or replace function public.creative_jobs_consume_draft()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'processing' and (old.status is distinct from 'processing') and new.draft_id is not null then
    update public.creative_drafts
       set status = 'consumed',
           consumed_at = now(),
           consumed_by_job = new.id
     where id = new.draft_id
       and status = 'ready';
  end if;
  return new;
end;
$$;

create trigger creative_jobs_consume_draft_trigger
  after update on public.creative_jobs
  for each row execute function public.creative_jobs_consume_draft();

-- =========================================================
-- 6) View: recommended_bases (ranking de copy reutilizável)
-- =========================================================
create or replace view public.recommended_bases as
select
  p.id,
  p.user_id,
  p.title,
  p.caption,
  p.content_category,
  p.post_type,
  p.status,
  p.scheduled_at,
  p.posted_at,
  p.quality_score,
  p.created_at,
  (
    coalesce(p.quality_score, 50)::float * 0.40
    + (case when length(coalesce(p.caption, '')) between 80 and 800 then 25 else 5 end)
    + (case
         when p.status = 'posted' then 25
         when p.status = 'scheduled' then 15
         else 0
       end)
    + greatest(0, 30 - extract(epoch from (now() - coalesce(p.posted_at, p.scheduled_at, p.created_at))) / 86400)
  )::numeric(10,2) as recommendation_score
from public.instagram_posts p
where p.status in ('posted', 'scheduled')
  and length(coalesce(p.caption, '')) >= 40;

-- View herda RLS da tabela base (instagram_posts já tem RLS por user_id)

-- =========================================================
-- 7) Realtime habilitado para jobs e items
-- =========================================================
alter publication supabase_realtime add table public.creative_jobs;
alter publication supabase_realtime add table public.creative_job_items;

-- =========================================================
-- 8) Cron: destrava jobs parados (heartbeat > 90s sem update)
-- =========================================================
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'creative-jobs-resumer') then
    perform cron.schedule(
      'creative-jobs-resumer',
      '*/2 * * * *',
      $cron$
      select net.http_post(
        url := 'https://project--f02a7ec3-5386-4414-a626-959aa4273978.lovable.app/api/public/hooks/resume-stuck-jobs',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'X-Cron-Token', 'creative-jobs-resumer-2026'
        ),
        body := jsonb_build_object('triggered_at', now())
      );
      $cron$
    );
  end if;
end
$$;