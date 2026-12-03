-- Atomic, CRM-wide duplicate checks. Existing ownership is preserved.
begin;

alter table public.leads add column if not exists crm_import_keys text[] not null default '{}';

create or replace function public.crm_import_phone_key(p_phone text)
returns text language sql immutable parallel safe as $$
  select case
    when length(digits) = 11 and left(digits, 1) = '0' then '91' || substr(digits, 2)
    when length(digits) = 10 and left(trim(coalesce(p_phone, '')), 1) <> '+' then '91' || digits
    else digits end
  from (select regexp_replace(regexp_replace(trim(coalesce(p_phone, '')), '^00', '+'), '[^0-9]', '', 'g') digits) normalized;
$$;

create index if not exists leads_import_email_idx on public.leads (lower(trim(email)));
create index if not exists leads_import_phone_idx on public.leads (public.crm_import_phone_key(phone));
create index if not exists leads_import_keys_idx on public.leads using gin (crm_import_keys);

create or replace function public.crm_import_leads(
  p_rows jsonb, p_actor_id text, p_actor_name text, p_actor_email text,
  p_owner_access boolean, p_assignee_id text
) returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  item jsonb;
  lead_row public.leads;
  matching_ids uuid[];
  keys text[];
  email_key text;
  phone_key text;
  assignee_name text;
  owner_names text;
  outcome text;
  details jsonb := '[]'::jsonb;
  row_number integer := 1;
  imported integer := 0;
  assigned integer := 0;
  skipped integer := 0;
begin
  perform public.crm_assert_actor_access(p_actor_id, p_owner_access);
  if not p_owner_access and p_assignee_id is distinct from p_actor_id then
    raise exception 'Only the owner can import for another team member.' using errcode = '42501';
  end if;
  if p_assignee_id is null and p_owner_access then
    assignee_name := 'Unassigned';
  else
    select coalesce(nullif(display_name, ''), email) into assignee_name
      from public.admin_users where user_id::text = p_assignee_id and active = true for share;
  end if;
  if assignee_name is null then
    if p_owner_access and p_assignee_id = p_actor_id and p_actor_id like 'env-admin:%' then
      assignee_name := p_actor_name;
    else raise exception 'Select an active team member.' using errcode = '22023'; end if;
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 then
    raise exception 'Import between 1 and 200 rows at a time.' using errcode = '22023';
  end if;

  -- Also excludes concurrent website/ad/manual writes until this batch commits.
  -- Row locks alone cannot lock a contact that does not exist yet.
  lock table public.leads in share row exclusive mode;
  for item in select value from jsonb_array_elements(p_rows) loop
    row_number := row_number + 1;
    email_key := lower(trim(coalesce(item->>'email', '')));
    phone_key := public.crm_import_phone_key(item->>'phone');
    select coalesce(array_agg(distinct value), '{}'::text[]) into keys
      from jsonb_array_elements_text(coalesce(item->'contact_keys', '[]'::jsonb));
    if email_key <> '' then keys := array_append(keys, 'email:' || email_key); end if;
    if phone_key <> '' then keys := array_append(keys, 'phone:' || phone_key); end if;
    if trim(coalesce(item->>'name', '')) = '' or cardinality(keys) = 0 then
      raise exception 'Row %: name and contact are required.', row_number using errcode = '22023';
    end if;
    select array_agg(id order by id) into matching_ids from public.leads
      where (email <> '' and 'email:' || lower(trim(email)) = any(keys))
        or (phone <> '' and 'phone:' || public.crm_import_phone_key(phone) = any(keys))
        or crm_import_keys && keys;

    if cardinality(matching_ids) > 1 then
      select string_agg(distinct coalesce(nullif(a.display_name, ''), a.email,
        case when nullif(l.assigned_to, '') is null then 'Unassigned' else 'Team member' end), ', ')
        into owner_names from public.leads l left join public.admin_users a on a.user_id::text = l.assigned_to
        where l.id = any(matching_ids);
      outcome := 'conflict';
      skipped := skipped + 1;
      -- Return only the uploaded contact and owner names, never another staff's lead data/IDs.
      details := details || jsonb_build_array(jsonb_build_object('row', row_number, 'name', item->>'name',
        'phone', item->>'phone', 'email', item->>'email', 'status', outcome, 'assigneeName', owner_names));
      continue;
    end if;

    if cardinality(matching_ids) = 1 then
      select * into lead_row from public.leads where id = matching_ids[1] for update;
      if nullif(lead_row.assigned_to, '') is null and p_assignee_id is null then
        outcome := 'unassigned'; skipped := skipped + 1;
      elsif nullif(lead_row.assigned_to, '') is null then
        update public.leads set assigned_to = p_assignee_id,
          last_modified_by = p_actor_id, last_modified_name = p_actor_name, last_modified_email = p_actor_email
          where id = lead_row.id returning * into lead_row;
        outcome := 'assigned'; assigned := assigned + 1;
      else
        outcome := 'already_assigned'; skipped := skipped + 1;
      end if;
      -- Persist aliases only for contacts owned by the selected assignee.
      if lead_row.assigned_to is not distinct from p_assignee_id then
        update public.leads set crm_import_keys = array(select distinct unnest(crm_import_keys || keys))
          where id = lead_row.id;
      end if;
      select coalesce(nullif(display_name, ''), email) into owner_names
        from public.admin_users where user_id::text = lead_row.assigned_to;
      owner_names := coalesce(owner_names, case when lead_row.assigned_to is not distinct from p_assignee_id then assignee_name else 'Team member' end);
    else
      insert into public.leads(name, phone, email, company, machine_interest, message,
        source, origin, assigned_to, created_by, created_by_name, created_by_email,
        last_modified_by, last_modified_name, last_modified_email, read, status, priority, crm_import_keys)
      values(item->>'name', coalesce(item->>'phone', ''), email_key, coalesce(item->>'company', ''),
        coalesce(item->>'machine_interest', ''), coalesce(nullif(item->>'message', ''), 'Imported sales enquiry.'),
        'staff-other', 'import', p_assignee_id, p_actor_id, p_actor_name, p_actor_email,
        p_actor_id, p_actor_name, p_actor_email, true, 'new', 'medium', keys)
      returning * into lead_row;
      outcome := 'imported'; imported := imported + 1; owner_names := assignee_name;
    end if;
    details := details || jsonb_build_array(jsonb_build_object('row', row_number, 'name', item->>'name',
      'phone', item->>'phone', 'email', item->>'email', 'status', outcome, 'assigneeName', owner_names,
      'leadId', case when p_owner_access or lead_row.assigned_to = p_actor_id then lead_row.id else null end));
  end loop;
  return jsonb_build_object('imported', imported, 'assigned', assigned, 'skipped', skipped, 'details', details);
end;
$$;

revoke all on function public.crm_import_leads(jsonb,text,text,text,boolean,text) from public, anon, authenticated;
grant execute on function public.crm_import_leads(jsonb,text,text,text,boolean,text) to service_role;
notify pgrst, 'reload schema';
commit;
