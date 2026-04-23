-- 1. Acelera creatives table
create table if not exists public.acelera_creatives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  batch_id uuid not null,
  slot_index int not null,
  reference_image_url text,
  prompt text not null default '',
  variation text,
  image_url text,
  status text not null default 'queued',
  error_message text,
  prompt_settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, slot_index)
);

-- Validation trigger (avoid CHECK so future statuses can be added without migration churn)
create or replace function public.acelera_validate_status()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status not in ('queued','processing','done','error') then
    raise exception 'Invalid acelera_creatives.status: %', new.status;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_acelera_validate_status on public.acelera_creatives;
create trigger trg_acelera_validate_status
before insert or update on public.acelera_creatives
for each row execute function public.acelera_validate_status();

create index if not exists idx_acelera_user_batch
  on public.acelera_creatives (user_id, batch_id, slot_index);
create index if not exists idx_acelera_user_created
  on public.acelera_creatives (user_id, created_at desc);

alter table public.acelera_creatives enable row level security;

drop policy if exists "acelera select own" on public.acelera_creatives;
create policy "acelera select own"
  on public.acelera_creatives for select
  using (auth.uid() = user_id);

drop policy if exists "acelera insert own" on public.acelera_creatives;
create policy "acelera insert own"
  on public.acelera_creatives for insert
  with check (auth.uid() = user_id);

drop policy if exists "acelera update own" on public.acelera_creatives;
create policy "acelera update own"
  on public.acelera_creatives for update
  using (auth.uid() = user_id);

drop policy if exists "acelera delete own" on public.acelera_creatives;
create policy "acelera delete own"
  on public.acelera_creatives for delete
  using (auth.uid() = user_id);

-- 2. Realtime fallback
alter table public.acelera_creatives replica identity full;
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename = 'acelera_creatives'
  ) then
    execute 'alter publication supabase_realtime add table public.acelera_creatives';
  end if;
end $$;

-- 3. Storage bucket
insert into storage.buckets (id, name, public)
values ('acelera-creatives', 'acelera-creatives', true)
on conflict (id) do nothing;

-- 4. Storage policies (user only writes inside own folder; public read)
drop policy if exists "acelera storage read public" on storage.objects;
create policy "acelera storage read public"
  on storage.objects for select to public
  using (bucket_id = 'acelera-creatives');

drop policy if exists "acelera storage insert own" on storage.objects;
create policy "acelera storage insert own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'acelera-creatives'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "acelera storage update own" on storage.objects;
create policy "acelera storage update own"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'acelera-creatives'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "acelera storage delete own" on storage.objects;
create policy "acelera storage delete own"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'acelera-creatives'
    and (storage.foldername(name))[1] = auth.uid()::text
  );