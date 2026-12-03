begin;

-- Keep only provider event identifiers after deletion so webhook replay/recovery
-- cannot recreate the customer's deleted lead. No contact data is kept here.
alter table public.crm_external_leads alter column lead_id drop not null;
alter table public.crm_external_leads add column if not exists deleted_at timestamptz;
alter table public.crm_external_leads drop constraint if exists crm_external_leads_lead_id_fkey;
alter table public.crm_external_leads add constraint crm_external_leads_lead_id_fkey foreign key(lead_id) references public.leads(id) on delete set null;

-- RPC is server-only. NextAuth exact developer identity and the PIN are checked
-- by DELETE /api/crm/leads/[id] before invocation. Recheck active owner in the transaction.
create or replace function public.crm_permanently_delete_lead(p_lead_id uuid, p_expected_name text, p_actor_id text)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare current_name text; mapping record;
begin
  perform public.crm_assert_actor_access(p_actor_id,true);
  -- Match the ingestion advisory lock order, then lock the lead.
  for mapping in select provider,external_id from public.crm_external_leads where lead_id=p_lead_id order by provider,external_id loop
    perform pg_advisory_xact_lock(hashtext(mapping.provider||':'||mapping.external_id));
  end loop;
  select name into current_name from public.leads where id=p_lead_id for update;
  if not found then raise exception 'Lead not found.' using errcode='P0002'; end if;
  if p_expected_name is null or current_name is distinct from p_expected_name then raise exception 'Lead confirmation mismatch.' using errcode='22023'; end if;
  update public.crm_external_leads set deleted_at=now() where lead_id=p_lead_id;
  -- Remove contact/message data from non-cascading CRM tables as well.
  delete from public.crm_provider_events where lead_id=p_lead_id;
  delete from public.crm_work_events where lead_id=p_lead_id;
  update public.crm_ad_lead_inbox set payload='{}'::jsonb,status='processed',lead_id=null,
    claim_token=null,locked_until=null,processed_at=now(),last_error=null
    where lead_id=p_lead_id or exists(select 1 from public.crm_external_leads e
      where e.lead_id=p_lead_id and e.provider=crm_ad_lead_inbox.provider and e.external_id=crm_ad_lead_inbox.external_id);
  -- Foreign keys cascade notes, email/WhatsApp requests, calls and notifications.
  -- Booked meetings are separate business records and are unlinked by their FK.
  delete from public.leads where id=p_lead_id;
  return p_lead_id;
end;
$$;
revoke all on function public.crm_permanently_delete_lead(uuid,text,text) from public,anon,authenticated;
grant execute on function public.crm_permanently_delete_lead(uuid,text,text) to service_role;

create or replace function public.crm_enqueue_ad_leads(p_events jsonb)
returns uuid[] language plpgsql security definer set search_path=public,pg_temp as $$
declare item jsonb; event_id uuid; result uuid[] := '{}';
begin
  if coalesce(jsonb_typeof(p_events),'') <> 'array' or jsonb_array_length(p_events) not between 1 and 100 then raise exception 'Invalid lead batch'; end if;
  for item in select value from jsonb_array_elements(p_events) loop
    if coalesce(item->>'provider','') not in ('google-ads','meta-ads')
       or coalesce(length(item->>'externalId'),0) not between 1 and 200
       or coalesce(jsonb_typeof(item->'payload'),'') <> 'object'
       or octet_length((item->'payload')::text) > 20000 then raise exception 'Invalid lead event'; end if;
    perform pg_advisory_xact_lock(hashtext((item->>'provider')||':'||(item->>'externalId')));
    if exists(select 1 from public.crm_external_leads where provider=item->>'provider' and external_id=item->>'externalId' and deleted_at is not null) then continue; end if;
    insert into public.crm_ad_lead_inbox(provider,external_id,payload)
      values(item->>'provider',item->>'externalId',item->'payload') on conflict(provider,external_id) do nothing;
    select id into event_id from public.crm_ad_lead_inbox where provider=item->>'provider' and external_id=item->>'externalId';
    result := array_append(result,event_id);
  end loop;
  return result;
end;
$$;

create or replace function public.crm_claim_ad_leads(p_ids uuid[] default null,p_limit integer default 5)
returns setof public.crm_ad_lead_inbox language sql security definer set search_path=public,pg_temp as $$
  with jobs as (
    select id from public.crm_ad_lead_inbox j where status<>'processed' and next_attempt_at<=now()
      and (locked_until is null or locked_until<=now()) and (p_ids is null or id=any(p_ids))
      and not exists(select 1 from public.crm_external_leads e where e.provider=j.provider and e.external_id=j.external_id and e.deleted_at is not null)
    order by created_at limit greatest(1,least(coalesce(p_limit,5),10)) for update skip locked
  )
  update public.crm_ad_lead_inbox j set status='processing',attempts=j.attempts+1,
    claim_token=gen_random_uuid(),locked_until=now()+interval '3 minutes'
  from jobs where j.id=jobs.id returning j.*;
$$;
commit;
