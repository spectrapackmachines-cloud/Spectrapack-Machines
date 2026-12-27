-- Apply after 20261126_ad_lead_recovery.sql. Replace the placeholder with the
-- project's server-only CRON_SECRET in a private SQL session; never commit it.
-- Vercel Hobby supplies daily fallbacks; Postgres runs these frequent workers.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $$
declare secret_id uuid;
begin
  select id into secret_id from vault.secrets where name='crm_ad_lead_cron_secret';
  if secret_id is null then
    perform vault.create_secret('__CRM_CRON_SECRET__','crm_ad_lead_cron_secret','Server-only authorization for CRM lead workers');
  else
    perform vault.update_secret(secret_id,'__CRM_CRON_SECRET__');
  end if;
end;
$$;
select cron.schedule('crm-ad-lead-recovery','*/5 * * * *',$job$
  select net.http_post(
    url:='https://spectrapackmachines.com/api/cron/lead-sync',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='crm_ad_lead_cron_secret')),
    body:='{}'::jsonb,timeout_milliseconds:=60000
  );
$job$);
select cron.schedule('crm-lead-notifications','* * * * *',$job$
  select net.http_post(
    url:='https://spectrapackmachines.com/api/cron/lead-notifications',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='crm_ad_lead_cron_secret')),
    body:='{}'::jsonb,timeout_milliseconds:=60000
  );
$job$);
commit;
