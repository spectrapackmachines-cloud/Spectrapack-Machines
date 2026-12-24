-- Apply after the CRM communications, phone calls, ad alerts and follow-up migrations.
-- Keep sales stage, assignment and follow-up history intact when categorising leads.
begin;

alter table public.leads add column if not exists temperature text;
alter table public.leads drop constraint if exists leads_temperature_check;
alter table public.leads add constraint leads_temperature_check
  check (temperature is null or temperature in ('hot', 'warm', 'cold', 'bogus'));
create index if not exists leads_assignee_temperature_idx on public.leads(assigned_to, temperature);

create or replace function public.crm_log_lead_temperature()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.lead_activities
    (lead_id, activity_type, body, actor_id, actor_name, actor_email, metadata)
  values (
    new.id, 'temperature_change',
    'Lead category changed from ' || coalesce(initcap(old.temperature), 'Unclassified') ||
      ' to ' || coalesce(initcap(new.temperature), 'Unclassified') || '.',
    new.last_modified_by, new.last_modified_name, new.last_modified_email,
    jsonb_build_object('temperature', jsonb_build_object('from', old.temperature, 'to', new.temperature))
  );
  return new;
end;
$$;
create or replace trigger crm_lead_temperature_history after update of temperature on public.leads
for each row when (old.temperature is distinct from new.temperature)
execute function public.crm_log_lead_temperature();
revoke all on function public.crm_log_lead_temperature() from public, anon, authenticated;

-- Call reservations use a table insert. Recheck under a lead row lock so an
-- employee's stale calling screen cannot reserve a call after a Bogus marking.
create or replace function public.crm_guard_call_lead_access()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare lead public.leads; owner_access boolean;
begin
  owner_access := new.actor_id like 'env-admin:%' or exists (
    select 1 from public.admin_users where user_id::text = new.actor_id
      and active and lower(role) in ('owner', 'admin', 'superadmin')
  );
  perform public.crm_assert_actor_access(new.actor_id, owner_access);
  select * into lead from public.leads where id = new.lead_id for update;
  if not found or (not owner_access and
    (lead.assigned_to is distinct from new.actor_id or lead.temperature = 'bogus')) then
    raise exception 'Lead access denied.' using errcode = '42501';
  end if;
  return new;
end;
$$;
create or replace trigger crm_call_lead_access before insert on public.crm_call_requests
for each row execute function public.crm_guard_call_lead_access();
revoke all on function public.crm_guard_call_lead_access() from public, anon, authenticated;

-- RPC definitions below retain their existing quotas, deduplication and actor
-- validation, adding Bogus checks to their locked lead reads.

create or replace function public.crm_record_activity(
  p_lead_id uuid, p_actor_id text, p_actor_name text, p_actor_email text,
  p_owner_access boolean, p_activity_type text, p_body text, p_outcome text, p_metadata jsonb
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare activity public.lead_activities;
begin
  perform public.crm_assert_actor_access(p_actor_id, p_owner_access);
  perform 1 from public.leads where id = p_lead_id
    and (p_owner_access or (assigned_to = p_actor_id and temperature is distinct from 'bogus')) for update;
  if not found then raise exception 'Lead access denied.' using errcode = '42501'; end if;
  insert into public.lead_activities
    (lead_id, activity_type, body, outcome, actor_id, actor_name, actor_email, metadata)
  values (p_lead_id, p_activity_type, p_body, p_outcome, p_actor_id, p_actor_name, p_actor_email, p_metadata)
  returning * into activity;
  return to_jsonb(activity);
end;
$$;
revoke all on function public.crm_record_activity(uuid,text,text,text,boolean,text,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.crm_record_activity(uuid,text,text,text,boolean,text,text,text,jsonb) to service_role;

create or replace function public.crm_reserve_email(
  p_request_id uuid, p_lead_id uuid, p_actor_id text, p_actor_name text,
  p_actor_email text, p_owner_access boolean, p_recipient text, p_subject text, p_body text
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  reservation public.crm_communications;
  activity public.lead_activities;
  current_email text;
begin
  perform public.crm_assert_actor_access(p_actor_id, p_owner_access);
  -- Serialize per-actor reservations so the sending quota is distributed and atomic.
  perform pg_advisory_xact_lock(hashtext('crm-email:' || p_actor_id));
  select email into current_email from public.leads where id = p_lead_id
    and (p_owner_access or (assigned_to = p_actor_id and temperature is distinct from 'bogus')) for update;
  if not found then raise exception 'Lead access denied.' using errcode = '42501'; end if;
  select * into reservation from public.crm_communications where id = p_request_id;
  if found then
    if reservation.actor_id <> p_actor_id or reservation.lead_id <> p_lead_id
      or reservation.subject <> p_subject or reservation.body <> p_body
      or reservation.recipient <> p_recipient then
      raise exception 'Email request ID was already used for another request.' using errcode = '42501';
    end if;
    select * into activity from public.lead_activities where id = reservation.activity_id;
    return jsonb_build_object('created', false, 'status', reservation.status, 'activity', to_jsonb(activity));
  end if;
  if trim(coalesce(current_email, '')) <> p_recipient then
    raise exception 'Lead email changed. Refresh the lead before sending.' using errcode = '42501';
  end if;
  if (select count(*) from public.crm_communications
      where actor_id = p_actor_id and created_at > now() - interval '15 minutes') >= 15 then
    raise exception 'Email sending limit reached. Wait 15 minutes before another send.' using errcode = 'P0001';
  end if;
  insert into public.crm_communications (id, lead_id, actor_id, actor_name, actor_email, recipient, subject, body)
    values (p_request_id, p_lead_id, p_actor_id, p_actor_name, p_actor_email, p_recipient, p_subject, p_body);
  insert into public.lead_activities (lead_id, activity_type, body, actor_id, actor_name, actor_email, metadata)
    values (p_lead_id, 'email_pending', 'Email submission reserved: ' || p_subject,
      p_actor_id, p_actor_name, p_actor_email,
      jsonb_build_object('requestId', p_request_id, 'channel', 'email', 'status', 'pending', 'contactConfirmed', false))
    returning * into activity;
  update public.crm_communications set activity_id = activity.id where id = p_request_id;
  return jsonb_build_object('created', true, 'status', 'pending', 'activity', to_jsonb(activity));
end;
$$;
revoke all on function public.crm_reserve_email(uuid,uuid,text,text,text,boolean,text,text,text) from public, anon, authenticated;
grant execute on function public.crm_reserve_email(uuid,uuid,text,text,text,boolean,text,text,text) to service_role;

create or replace function public.crm_reserve_whatsapp(
  p_request_id uuid, p_lead_id uuid, p_actor_id text, p_owner_access boolean, p_recipient text, p_body text
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare current_row public.crm_whatsapp_outbound; lead_owner text;
begin
  perform public.crm_assert_actor_access(p_actor_id, p_owner_access);
  if p_recipient !~ '^[1-9][0-9]{7,14}$' or length(p_body) not between 1 and 4000 then raise exception 'Invalid WhatsApp message'; end if;
  select assigned_to into lead_owner from public.leads where id=p_lead_id and (p_owner_access or temperature is distinct from 'bogus') for update;
  if not found then raise exception 'Lead access denied.' using errcode = '42501'; end if;
  if not p_owner_access and lead_owner is distinct from p_actor_id then raise exception 'Lead access denied'; end if;
  select * into current_row from public.crm_whatsapp_outbound where request_id=p_request_id for update;
  if found then
    if current_row.lead_id is distinct from p_lead_id or current_row.actor_id is distinct from p_actor_id
      or current_row.recipient is distinct from p_recipient or current_row.body is distinct from p_body then
      raise exception 'WhatsApp request does not match the reserved message';
    end if;
    return jsonb_build_object('created',false,'status',current_row.status,'provider_id',current_row.provider_id);
  end if;
  insert into public.crm_whatsapp_outbound(request_id,lead_id,actor_id,recipient,body)
    values(p_request_id,p_lead_id,p_actor_id,p_recipient,p_body);
  return jsonb_build_object('created',true,'status','reserved','provider_id',null);
end; $$;
revoke all on function public.crm_reserve_whatsapp(uuid,uuid,text,boolean,text,text) from public, anon, authenticated;
grant execute on function public.crm_reserve_whatsapp(uuid,uuid,text,boolean,text,text) to service_role;

create or replace function public.enqueue_crm_followups() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare queued integer;
begin
  insert into public.crm_mobile_push_jobs(lead_id,kind,assignee_id,follow_up_at)
  select id,'follow_up',assigned_to,next_follow_up_at from public.leads
  where temperature is distinct from 'bogus' and assigned_to is not null and status not in ('won','lost','spam')
    and next_follow_up_at between now()-interval '24 hours' and now()
  on conflict do nothing;
  get diagnostics queued=row_count;
  return queued;
end $$;
revoke all on function public.enqueue_crm_followups() from public, anon, authenticated;
grant execute on function public.enqueue_crm_followups() to service_role;

create or replace function public.crm_employee_progress(p_actor_id text,p_owner_access boolean)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  perform public.crm_assert_actor_access(p_actor_id,p_owner_access);
  with mine as materialized (select * from public.leads where assigned_to=p_actor_id and (p_owner_access or temperature is distinct from 'bogus')),
  contacts as materialized (
    select a.id,a.lead_id,a.created_at,a.activity_type,l.name from public.lead_activities a join mine l on l.id=a.lead_id
    where a.actor_id=p_actor_id and a.metadata->>'source'='employee_report' and a.metadata->>'contactConfirmed'='true'
    and a.activity_type in ('call','whatsapp','email','meeting','site_visit')
  ), bounds as (select date_trunc('day',now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata' as today),
  last_contact as (select * from contacts order by created_at desc,id desc limit 1),
  yesterday as (select c.* from contacts c,bounds b where c.created_at>=b.today-interval '1 day' and c.created_at<b.today order by c.created_at desc,c.id desc limit 1)
  select jsonb_build_object(
    'lastContact',(select jsonb_build_object('leadId',lead_id,'name',name,'at',created_at,'channel',activity_type) from last_contact),
    'yesterdayLastContact',(select jsonb_build_object('leadId',lead_id,'name',name,'at',created_at,'channel',activity_type) from yesterday),
    'assignedSinceLastContact',case when exists(select 1 from last_contact) then (select count(*) from mine where assigned_at>(select created_at from last_contact)) else null end,
    'assignedSinceYesterdayContact',case when exists(select 1 from yesterday) then (select count(*) from mine where assigned_at>(select created_at from yesterday)) else null end,
    'assignedToday',(select count(*) from mine,bounds where assigned_at>=today),
    'contactedToday',(select count(distinct lead_id) from contacts,bounds where created_at>=today),
    'contactedYesterday',(select count(distinct lead_id) from contacts,bounds where created_at>=today-interval '1 day' and created_at<today),
    'assignedTotal',(select count(*) from mine),
    'pending',(select count(*) from mine where status not in ('won','lost','spam')),
    'untouched',(select count(*) from mine l where status not in ('won','lost','spam') and not exists(select 1 from contacts c where c.lead_id=l.id and c.created_at>=coalesce(l.assigned_at,l.created_at))),
    'won',(select count(*) from mine where status='won'),
    'quotationsSent',(select count(*) from mine where quotation_sent_at is not null),
    'asOf',now()) into result;
  return result;
end $$;
revoke all on function public.crm_employee_progress(text,boolean) from public, anon, authenticated;
grant execute on function public.crm_employee_progress(text,boolean) to service_role;

notify pgrst, 'reload schema';
commit;
