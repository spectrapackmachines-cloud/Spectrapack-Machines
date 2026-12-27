begin;
alter table public.crm_mobile_push_jobs alter column lead_id drop not null;
alter table public.crm_mobile_push_jobs drop constraint if exists crm_mobile_push_jobs_kind_check;
alter table public.crm_mobile_push_jobs add constraint crm_mobile_push_jobs_kind_check check(kind in ('new','assigned','follow_up','release'));
alter table public.crm_mobile_push_jobs add column if not exists release_id text;
alter table public.crm_mobile_push_jobs drop constraint if exists crm_push_target_check;
alter table public.crm_mobile_push_jobs add constraint crm_push_target_check check(
 (kind='release' and release_id is not null and lead_id is null) or (kind<>'release' and lead_id is not null and release_id is null)
);
create unique index if not exists crm_release_push_once on public.crm_mobile_push_jobs(release_id) where kind='release';
create or replace function public.enqueue_crm_release(p_release_id text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if p_release_id is null or length(p_release_id)>160 or p_release_id !~ '^[a-zA-Z0-9_.-]+$' then raise exception 'Invalid release';end if;
  insert into public.crm_mobile_push_jobs(kind,release_id) values('release',p_release_id) on conflict do nothing;
end $$;
revoke all on function public.enqueue_crm_release(text) from public,anon,authenticated;
grant execute on function public.enqueue_crm_release(text) to service_role;
notify pgrst,'reload schema';
commit;
