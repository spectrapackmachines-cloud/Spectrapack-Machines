-- Apply after 20261207_crm_followup_productivity.sql. Reuses the existing
-- server-only Vault secret from supabase/ad-lead-scheduler.sql.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
do $$ begin
  if not exists(select 1 from vault.decrypted_secrets where name='crm_ad_lead_cron_secret' and decrypted_secret <> '__CRM_CRON_SECRET__') then
    raise exception 'Configure crm_ad_lead_cron_secret in Supabase Vault with the existing production CRON_SECRET before scheduling reminders.';
  end if;
end $$;
select cron.schedule('crm-lead-notifications','* * * * *',$job$
  select net.http_post(
    url:='https://spectrapackmachines.com/api/cron/lead-notifications',
    headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='crm_ad_lead_cron_secret')),
    body:='{}'::jsonb,timeout_milliseconds:=60000
  );
$job$);
commit;
