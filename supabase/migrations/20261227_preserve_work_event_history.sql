begin;

-- Keep historical audit records on the VPS without expanding the active
-- 30-day work report or retaining expired device coordinates.
create table if not exists public.crm_work_event_archive (
  id bigint primary key,
  archived_at timestamptz not null default now(),
  record jsonb not null,
  check (jsonb_typeof(record) = 'object'),
  check ((record->>'id')::bigint = id)
);
alter table public.crm_work_event_archive enable row level security;
revoke all on public.crm_work_event_archive from public, anon, authenticated, service_role;

create or replace function public.crm_prune_work_visibility() returns void
language sql security definer set search_path=public,pg_temp as $$
  update public.crm_work_devices
  set latitude=null,longitude=null,accuracy_m=null,location_captured_at=null
  where location_captured_at < now()-interval '3 minutes';

  with expired as (
    delete from public.crm_work_events
    where created_at < now()-interval '30 days'
    returning *
  )
  insert into public.crm_work_event_archive(id,record)
  select expired.id,to_jsonb(expired) from expired
  on conflict (id) do nothing;
$$;
revoke all on function public.crm_prune_work_visibility() from public, anon, authenticated;
grant execute on function public.crm_prune_work_visibility() to service_role;

commit;
