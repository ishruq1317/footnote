-- Demo sandboxes: each anonymous visitor gets a private copy of the template company,
-- so nobody can break the demo for the next person. Sandboxes older than 24 hours are purged.

create function public.create_demo_sandbox() returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); tpl uuid; org uuid;
begin
  if uid is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false then
    raise exception 'the demo is for anonymous visitors';
  end if;
  select m.organisation_id into org from public.memberships m
    join public.organisations o on o.id = m.organisation_id
    where m.user_id = uid and o.is_demo limit 1;
  if org is not null then return org; end if;

  select id into tpl from public.organisations where is_template order by created_at limit 1;
  if tpl is null then raise exception 'no demo template'; end if;

  perform set_config('footnote.skip_audit', 'on', true);
  insert into public.organisations (name, country, employees, revenue, currency, reporting_year, base_year, is_demo)
    select name, country, employees, revenue, currency, reporting_year, base_year, true
    from public.organisations where id = tpl
    returning id into org;
  insert into public.memberships (organisation_id, user_id, role) values (org, uid, 'owner');

  create temp table _site_map on commit drop as
    select id as old_id, gen_random_uuid() as new_id from public.sites where organisation_id = tpl;
  insert into public.sites (id, organisation_id, name, country)
    select m.new_id, org, s.name, s.country from public.sites s join pg_temp._site_map m on m.old_id = s.id;

  create temp table _act_map on commit drop as
    select id as old_id, gen_random_uuid() as new_id from public.activity_records where organisation_id = tpl;
  insert into public.activity_records (id, organisation_id, site_id, category, quantity, unit, period_start, period_end, quality, region, notes, created_by)
    select am.new_id, org, sm.new_id, a.category, a.quantity, a.unit, a.period_start, a.period_end, a.quality, a.region, a.notes, uid
    from public.activity_records a
    join pg_temp._act_map am on am.old_id = a.id
    join pg_temp._site_map sm on sm.old_id = a.site_id;

  insert into public.results (organisation_id, activity_id, factor_id, factor_key, factor_version, factor_value, scope, method, quantity, unit, kg_co2e, note, stale)
    select org, am.new_id, r.factor_id, r.factor_key, r.factor_version, r.factor_value, r.scope, r.method, r.quantity, r.unit, r.kg_co2e, r.note, r.stale
    from public.results r join pg_temp._act_map am on am.old_id = r.activity_id;

  insert into public.targets (organisation_id, base_year, target_year, reduction_pct, scopes)
    select org, base_year, target_year, reduction_pct, scopes from public.targets where organisation_id = tpl;
  insert into public.actions (organisation_id, title, expected_saving_kg, cost, owner_name, due_date, status)
    select org, title, expected_saving_kg, cost, owner_name, due_date, status from public.actions where organisation_id = tpl;

  drop table pg_temp._site_map;
  drop table pg_temp._act_map;
  return org;
end $$;
revoke execute on function public.create_demo_sandbox from public, anon;
grant execute on function public.create_demo_sandbox to authenticated;

create function public.purge_demo_sandboxes() returns integer
language plpgsql security definer set search_path = '' as $$
declare orgs uuid[]; n integer;
begin
  perform set_config('footnote.purge', 'on', true);
  perform set_config('footnote.skip_audit', 'on', true);
  select coalesce(array_agg(id), '{}') into orgs from public.organisations
    where is_demo and created_at < now() - interval '24 hours';
  delete from public.organisations where id = any(orgs);
  delete from public.audit_log where organisation_id = any(orgs);
  delete from auth.users where is_anonymous and created_at < now() - interval '24 hours';
  n := coalesce(array_length(orgs, 1), 0);
  return n;
end $$;
revoke execute on function public.purge_demo_sandboxes from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('purge-demo-sandboxes', '17 * * * *', 'select public.purge_demo_sandboxes()');
