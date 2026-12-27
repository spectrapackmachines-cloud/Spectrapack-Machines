begin;
create table if not exists public.crm_mobile_devices (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  device_id uuid not null,
  fcm_token text not null unique,
  secret_hash text not null,
  enabled boolean not null default true,
  registered_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  unique(user_id,device_id)
);
create table if not exists public.crm_mobile_push_jobs (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  kind text not null check(kind in ('new','assigned')),
  assignee_id text,
  created_at timestamptz not null default now(),
  status text not null default 'pending' check(status in ('pending','processing','sent')),
  attempts integer not null default 0,
  locked_until timestamptz,
  claim_token uuid
);
create index if not exists crm_mobile_push_pending on public.crm_mobile_push_jobs(status,created_at);
alter table public.crm_mobile_devices enable row level security;
alter table public.crm_mobile_push_jobs enable row level security;
revoke all on public.crm_mobile_devices,public.crm_mobile_push_jobs from anon,authenticated;
grant all on public.crm_mobile_devices,public.crm_mobile_push_jobs to service_role;

create or replace function public.queue_crm_mobile_push() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if TG_OP='INSERT' then
    insert into public.crm_mobile_push_jobs(lead_id,kind,assignee_id) values(new.id,'new',new.assigned_to);
  elsif new.assigned_to is distinct from old.assigned_to and new.assigned_to is not null then
    insert into public.crm_mobile_push_jobs(lead_id,kind,assignee_id) values(new.id,'assigned',new.assigned_to);
  end if;
  return new;
end $$;
create or replace trigger crm_mobile_push_queue after insert or update of assigned_to on public.leads for each row execute function public.queue_crm_mobile_push();

create or replace function public.claim_crm_mobile_push(p_lead_id uuid default null)
returns setof public.crm_mobile_push_jobs language sql security definer set search_path=public,pg_temp as $$
  with candidate as (
    select id from public.crm_mobile_push_jobs
    where status <> 'sent' and (locked_until is null or locked_until < now())
      and (p_lead_id is null or lead_id=p_lead_id)
    order by created_at for update skip locked limit 1
  )
  update public.crm_mobile_push_jobs j set status='processing',attempts=attempts+1,
    locked_until=now()+interval '2 minutes',claim_token=gen_random_uuid()
  from candidate c where j.id=c.id returning j.*;
$$;
revoke all on function public.queue_crm_mobile_push() from public,anon,authenticated;
revoke all on function public.claim_crm_mobile_push(uuid) from public,anon,authenticated;
grant execute on function public.claim_crm_mobile_push(uuid) to service_role;
commit;
