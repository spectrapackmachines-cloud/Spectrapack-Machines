begin;

-- The webhook acknowledges only after this inbox is committed. No provider keys
-- or tokens belong in payload; completed payloads are cleared after CRM storage.
create table if not exists public.crm_ad_lead_inbox (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('google-ads', 'meta-ads')),
  external_id text not null check (length(external_id) between 1 and 200),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  status text not null default 'pending' check (status in ('pending','processing','processed')),
  attempts integer not null default 0,
  claim_token uuid,
  locked_until timestamptz,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  lead_id uuid references public.leads(id) on delete set null,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  unique(provider, external_id)
);
create index if not exists crm_ad_lead_inbox_due on public.crm_ad_lead_inbox(next_attempt_at, created_at) where status <> 'processed';
alter table public.crm_ad_lead_inbox enable row level security;
revoke all on public.crm_ad_lead_inbox from public, anon, authenticated;
grant select on public.crm_ad_lead_inbox to service_role;

create or replace function public.crm_enqueue_ad_leads(p_events jsonb)
returns uuid[] language plpgsql security definer set search_path = public, pg_temp as $$
declare item jsonb; event_id uuid; result uuid[] := '{}';
begin
  if coalesce(jsonb_typeof(p_events),'') <> 'array' or jsonb_array_length(p_events) not between 1 and 100 then raise exception 'Invalid lead batch'; end if;
  for item in select value from jsonb_array_elements(p_events) loop
    if coalesce(item->>'provider','') not in ('google-ads','meta-ads')
       or coalesce(length(item->>'externalId'),0) not between 1 and 200
       or coalesce(jsonb_typeof(item->'payload'),'') <> 'object'
       or octet_length((item->'payload')::text) > 20000 then raise exception 'Invalid lead event'; end if;
    insert into public.crm_ad_lead_inbox(provider, external_id, payload)
      values(item->>'provider', item->>'externalId', item->'payload') on conflict(provider,external_id) do nothing;
    select id into event_id from public.crm_ad_lead_inbox where provider=item->>'provider' and external_id=item->>'externalId';
    result := array_append(result,event_id);
  end loop;
  return result;
end;
$$;

create or replace function public.crm_claim_ad_leads(p_ids uuid[] default null, p_limit integer default 5)
returns setof public.crm_ad_lead_inbox language sql security definer set search_path = public, pg_temp as $$
  with jobs as (
    select id from public.crm_ad_lead_inbox
    where status <> 'processed' and next_attempt_at <= now()
      and (locked_until is null or locked_until <= now()) and (p_ids is null or id=any(p_ids))
    order by created_at limit greatest(1,least(coalesce(p_limit,5),10)) for update skip locked
  )
  update public.crm_ad_lead_inbox j set status='processing', attempts=j.attempts+1,
    claim_token=gen_random_uuid(), locked_until=now()+interval '3 minutes'
  from jobs where j.id=jobs.id returning j.*;
$$;

create or replace function public.crm_finish_ad_lead(p_id uuid, p_claim_token uuid, p_lead_id uuid default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare affected integer;
begin
  -- A stale worker cannot acknowledge or reschedule another worker's reservation.
  update public.crm_ad_lead_inbox set
    status=case when p_lead_id is null then 'pending' else 'processed' end,
    lead_id=coalesce(p_lead_id,lead_id), processed_at=case when p_lead_id is null then null else now() end,
    payload=case when p_lead_id is null then payload else '{}'::jsonb end,
    locked_until=null, claim_token=null,
    next_attempt_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts,7))::integer)),
    last_error=case when p_lead_id is null then 'Lead processing failed; automatic retry scheduled. Check provider credentials and connectivity.' else null end
    where id=p_id and claim_token=p_claim_token and status='processing';
  get diagnostics affected = row_count;
  return affected=1;
end;
$$;

create table if not exists public.crm_lead_recovery_state (
  provider text primary key check(provider in ('google-ads','meta-ads')),
  cursor jsonb,
  claim_token uuid,
  locked_until timestamptz,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  failures integer not null default 0,
  next_attempt_at timestamptz not null default now()
);
alter table public.crm_lead_recovery_state enable row level security;
revoke all on public.crm_lead_recovery_state from public,anon,authenticated;
grant select on public.crm_lead_recovery_state to service_role;

create or replace function public.crm_claim_lead_recovery(p_provider text)
returns setof public.crm_lead_recovery_state language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if p_provider not in ('google-ads','meta-ads') then raise exception 'Invalid provider'; end if;
  insert into public.crm_lead_recovery_state(provider) values(p_provider) on conflict do nothing;
  return query update public.crm_lead_recovery_state set claim_token=gen_random_uuid(),
    locked_until=now()+interval '3 minutes',last_attempt_at=now()
    where provider=p_provider and next_attempt_at<=now() and (locked_until is null or locked_until<=now()) returning *;
end;
$$;

create or replace function public.crm_finish_lead_recovery(p_provider text,p_claim_token uuid,p_cursor jsonb,p_ok boolean)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare affected integer;
begin
  update public.crm_lead_recovery_state set
    cursor=case when p_ok then p_cursor when failures>=3 then null else cursor end,
    last_success_at=case when p_ok then now() else last_success_at end,
    last_error=case when p_ok then null else 'Provider recovery failed; cursor retained for automatic retry.' end,
    failures=case when p_ok then 0 else failures+1 end,
    next_attempt_at=now()+case when p_ok then interval '1 minute' else make_interval(secs=>least(3600,60*power(2,least(failures,6))::integer)) end,
    locked_until=null,claim_token=null where provider=p_provider and claim_token=p_claim_token;
  get diagnostics affected = row_count; return affected=1;
end;
$$;

revoke all on function public.crm_enqueue_ad_leads(jsonb) from public,anon,authenticated;
revoke all on function public.crm_claim_ad_leads(uuid[],integer) from public,anon,authenticated;
revoke all on function public.crm_finish_ad_lead(uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.crm_claim_lead_recovery(text) from public,anon,authenticated;
revoke all on function public.crm_finish_lead_recovery(text,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.crm_enqueue_ad_leads(jsonb) to service_role;
grant execute on function public.crm_claim_ad_leads(uuid[],integer) to service_role;
grant execute on function public.crm_finish_ad_lead(uuid,uuid,uuid) to service_role;
grant execute on function public.crm_claim_lead_recovery(text) to service_role;
grant execute on function public.crm_finish_lead_recovery(text,uuid,jsonb,boolean) to service_role;
notify pgrst, 'reload schema';
commit;
