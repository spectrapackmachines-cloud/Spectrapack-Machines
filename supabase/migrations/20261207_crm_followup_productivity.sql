begin;
alter table public.leads add column if not exists assigned_at timestamptz;
alter table public.leads add column if not exists quotation_sent_at timestamptz;
-- Recover quotation history before backfills can touch updated_at. A generic
-- quotation note is not evidence that a quotation was sent.
update public.leads l set quotation_sent_at=coalesce((select min(a.created_at) from public.lead_activities a where a.lead_id=l.id and (a.metadata->'status'->>'to'='quoted' or (a.activity_type='quote' and a.metadata->>'quotationSentAt' is not null))),case when l.status='quoted' then l.updated_at end)
where l.quotation_sent_at is null and (l.status='quoted' or exists(select 1 from public.lead_activities a where a.lead_id=l.id and (a.metadata->'status'->>'to'='quoted' or (a.activity_type='quote' and a.metadata->>'quotationSentAt' is not null))));
-- Recover assignment dates from the audit trail, never updated_at.
update public.leads l set assigned_at=coalesce((select max(a.created_at) from public.lead_activities a where a.lead_id=l.id and a.metadata->'assigned_to'->>'to'=l.assigned_to),l.created_at) where l.assigned_to is not null and l.assigned_at is null;
create or replace function public.crm_track_sales_dates() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if TG_OP='INSERT' then
    new.assigned_at:=case when new.assigned_to is not null then now() end;
  elsif new.assigned_to is distinct from old.assigned_to then
    new.assigned_at:=case when new.assigned_to is not null then now() end;
  end if;
  if TG_OP='UPDATE' and old.quotation_sent_at is not null then new.quotation_sent_at:=old.quotation_sent_at; end if;
  if new.status='quoted' and new.quotation_sent_at is null then new.quotation_sent_at:=now(); end if;
  return new;
end $$;
create or replace trigger crm_sales_dates before insert or update on public.leads for each row execute function public.crm_track_sales_dates();
create index if not exists crm_employee_assignment_date on public.leads(assigned_to,assigned_at);
create or replace function public.crm_log_quotation_sent() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.lead_activities(lead_id,activity_type,body,actor_id,actor_name,actor_email,metadata)
  values(new.id,'quote','Quotation marked as sent by employee.',new.last_modified_by,new.last_modified_name,new.last_modified_email,
    jsonb_build_object('source','employee_report','quotationSentAt',new.quotation_sent_at,'contactConfirmed',false));
  return new;
end $$;
create or replace trigger crm_quotation_sent_history after update of quotation_sent_at on public.leads for each row
when(old.quotation_sent_at is null and new.quotation_sent_at is not null) execute function public.crm_log_quotation_sent();
create index if not exists crm_followup_schedule on public.leads(next_follow_up_at) where assigned_to is not null and status not in ('won','lost','spam');
alter table public.crm_mobile_push_jobs drop constraint if exists crm_mobile_push_jobs_kind_check;
alter table public.crm_mobile_push_jobs add constraint crm_mobile_push_jobs_kind_check check(kind in ('new','assigned','follow_up'));
alter table public.crm_mobile_push_jobs add column if not exists follow_up_at timestamptz;
create unique index if not exists crm_followup_once on public.crm_mobile_push_jobs(lead_id,assignee_id,follow_up_at) where kind='follow_up';
create or replace function public.enqueue_crm_followups() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare queued integer;
begin
  insert into public.crm_mobile_push_jobs(lead_id,kind,assignee_id,follow_up_at)
  select id,'follow_up',assigned_to,next_follow_up_at from public.leads
  where assigned_to is not null and status not in ('won','lost','spam')
    and next_follow_up_at between now()-interval '24 hours' and now()
  on conflict do nothing;
  get diagnostics queued=row_count;
  return queued;
end $$;
revoke all on function public.enqueue_crm_followups() from public,anon,authenticated;
grant execute on function public.enqueue_crm_followups() to service_role;

create or replace function public.crm_employee_progress(p_actor_id text,p_owner_access boolean)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  perform public.crm_assert_actor_access(p_actor_id,p_owner_access);
  with mine as materialized (select * from public.leads where assigned_to=p_actor_id),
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
revoke all on function public.crm_employee_progress(text,boolean) from public,anon,authenticated;
grant execute on function public.crm_employee_progress(text,boolean) to service_role;
notify pgrst,'reload schema';
commit;
