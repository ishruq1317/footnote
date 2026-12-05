-- Footnote schema. Row Level Security is the security boundary: every table has it,
-- every row carries organisation_id, and roles are read from memberships, never the client.

create type public.member_role as enum ('viewer', 'editor', 'owner'); -- ordered: viewer < editor < owner
create type public.quality_flag as enum ('measured', 'calculated', 'estimated');

create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  country text not null check (country ~ '^[A-Z]{2}$'),
  employees integer check (employees >= 0),
  revenue numeric check (revenue >= 0),
  currency text not null default 'EUR' check (currency ~ '^[A-Z]{3}$'),
  reporting_year integer not null check (reporting_year between 2000 and 2100),
  base_year integer check (base_year between 2000 and 2100),
  is_demo boolean not null default false,
  is_template boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.memberships (
  organisation_id uuid not null references public.organisations on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role public.member_role not null,
  created_at timestamptz not null default now(),
  primary key (organisation_id, user_id)
);
create index on public.memberships (user_id);

-- True when the current user belongs to org with at least min_role.
create function public.has_role(org uuid, min_role public.member_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.memberships m
    where m.organisation_id = org and m.user_id = (select auth.uid()) and m.role >= min_role
  )
$$;

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations on delete cascade,
  name text not null check (length(trim(name)) between 1 and 200),
  country text not null check (country ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  unique (id, organisation_id)
);
create index on public.sites (organisation_id);

create table public.activity_records (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations on delete cascade,
  site_id uuid not null,
  category text not null check (category in (
    'natural_gas', 'heating_oil', 'lpg', 'fleet_diesel', 'fleet_petrol',
    'electricity', 'district_heating',
    'air_domestic', 'air_short_haul', 'air_long_haul', 'rail', 'rail_international', 'car_travel', 'hotel_nights',
    'commute_car', 'commute_bus', 'commute_rail')),
  quantity numeric not null check (quantity >= 0 and quantity < 1e12),
  unit text not null check (length(unit) between 1 and 20),
  period_start date not null,
  period_end date not null,
  quality public.quality_flag not null,
  region text check (region ~ '^[A-Z]{2}$'), -- where the activity happened, if not the site's country (hotels)
  evidence_path text,
  notes text check (length(notes) <= 2000),
  import_hash text, -- set by CSV import; stops the same row being imported twice
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start),
  unique (organisation_id, import_hash),
  unique (id, organisation_id),
  foreign key (site_id, organisation_id) references public.sites (id, organisation_id) on delete cascade
);
create index on public.activity_records (organisation_id, period_start);

-- Factors are never edited in place: a change is a new row with the next version.
create table public.emission_factors (
  id text primary key,
  factor_key text not null,
  version integer not null check (version >= 1),
  organisation_id uuid references public.organisations on delete cascade, -- null = global library
  category text not null,
  region text not null check (region ~ '^[A-Z]{2}$'),
  year integer not null check (year between 1990 and 2100),
  unit text not null,
  method text check (method in ('location', 'market')),
  kg_co2e_per_unit numeric not null check (kg_co2e_per_unit >= 0),
  source_name text not null check (length(trim(source_name)) > 0),
  source_url text,
  source_ref text,
  publication_year integer,
  retrieved_on date,
  licence text,
  is_sample boolean not null default false,
  notes text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now(),
  unique (factor_key, version)
);
create index on public.emission_factors (category, region, year);

create table public.unit_conversions (
  from_unit text not null,
  to_unit text not null,
  multiplier numeric not null check (multiplier > 0),
  note text not null,
  primary key (from_unit, to_unit)
);

create table public.results (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations on delete cascade,
  activity_id uuid not null,
  factor_id text not null references public.emission_factors,
  factor_key text not null,
  factor_version integer not null,
  factor_value numeric not null,
  scope smallint not null check (scope between 1 and 3),
  method text check (method in ('location', 'market')), -- null: counts in both totals
  quantity numeric not null, -- in the factor's unit
  unit text not null,
  kg_co2e numeric not null,
  note text,
  stale boolean not null default false,
  calculated_at timestamptz not null default now(),
  foreign key (activity_id, organisation_id) references public.activity_records (id, organisation_id) on delete cascade
);
create unique index results_activity_method on public.results (activity_id, coalesce(method, ''));
create index on public.results (organisation_id);
create index on public.results (factor_key);

create table public.targets (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null unique references public.organisations on delete cascade,
  base_year integer not null check (base_year between 2000 and 2100),
  target_year integer not null check (target_year between 2000 and 2100),
  reduction_pct numeric not null check (reduction_pct > 0 and reduction_pct <= 100),
  scopes text not null default '1+2' check (scopes in ('1+2', '1+2+3')),
  created_at timestamptz not null default now(),
  check (target_year > base_year)
);

create table public.actions (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations on delete cascade,
  title text not null check (length(trim(title)) between 1 and 200),
  expected_saving_kg numeric not null default 0 check (expected_saving_kg >= 0),
  cost numeric check (cost >= 0),
  owner_name text check (length(owner_name) <= 120),
  due_date date,
  status text not null default 'planned' check (status in ('planned', 'in_progress', 'done')),
  created_at timestamptz not null default now()
);
create index on public.actions (organisation_id);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations on delete cascade,
  year integer not null,
  language text not null check (language in ('en', 'de', 'fr', 'es', 'it', 'nl')),
  snapshot jsonb not null,
  created_by uuid default auth.uid() references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index on public.reports (organisation_id);

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations on delete cascade,
  report_id uuid not null references public.reports on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations on delete cascade,
  role public.member_role not null check (role <> 'owner'),
  code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  email text,
  created_by uuid default auth.uid() references auth.users on delete set null,
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_by uuid references auth.users on delete set null,
  accepted_at timestamptz
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  organisation_id uuid, -- no FK: the trail outlives the row it describes
  table_name text not null,
  record_id text not null,
  action text not null check (action in ('insert', 'update', 'delete')),
  actor uuid,
  at timestamptz not null default now(),
  before jsonb,
  after jsonb
);
create index on public.audit_log (organisation_id, table_name, record_id);

-- ---------------------------------------------------------------- triggers

create function public.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('footnote.skip_audit', true) = 'on' then
    return coalesce(new, old);
  end if;
  insert into public.audit_log (organisation_id, table_name, record_id, action, actor, before, after)
  values (
    coalesce(new.organisation_id, old.organisation_id), tg_table_name, coalesce(new.id, old.id)::text,
    lower(tg_op), auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger audit_activity after insert or update or delete on public.activity_records
  for each row execute function public.audit();
create trigger audit_factors after insert or update or delete on public.emission_factors
  for each row execute function public.audit();

create function public.audit_log_append_only() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('footnote.purge', true) = 'on' then
    return old;
  end if;
  raise exception 'audit_log is append-only';
end $$;
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.audit_log_append_only();

create function public.factors_immutable() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('footnote.purge', true) = 'on' then
    return old;
  end if;
  if tg_op = 'DELETE' and old.organisation_id is not null and not exists (select 1 from public.organisations o where o.id = old.organisation_id) then
    return old; -- cascade from a deleted organisation
  end if;
  raise exception 'emission factors are never edited in place; add a new version';
end $$;
create trigger factors_immutable before update or delete on public.emission_factors
  for each row execute function public.factors_immutable();

-- A new factor version flags the results that used older versions of the same factor.
-- A new company override flags that company's results in the same category.
create function public.flag_stale_results() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.results set stale = true
  where factor_key = new.factor_key and factor_version < new.version;
  if new.organisation_id is not null then
    update public.results r set stale = true
    from public.activity_records a
    where r.activity_id = a.id and a.organisation_id = new.organisation_id and a.category = new.category;
  end if;
  return new;
end $$;
create trigger flag_stale_results after insert on public.emission_factors
  for each row execute function public.flag_stale_results();

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;
create trigger touch_activity before update on public.activity_records
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------- RLS

alter table public.organisations enable row level security;
alter table public.memberships enable row level security;
alter table public.sites enable row level security;
alter table public.activity_records enable row level security;
alter table public.emission_factors enable row level security;
alter table public.unit_conversions enable row level security;
alter table public.results enable row level security;
alter table public.targets enable row level security;
alter table public.actions enable row level security;
alter table public.reports enable row level security;
alter table public.share_links enable row level security;
alter table public.invites enable row level security;
alter table public.audit_log enable row level security;

create policy "members read" on public.organisations for select to authenticated using (public.has_role(id, 'viewer'));
create policy "owners update" on public.organisations for update to authenticated using (public.has_role(id, 'owner')) with check (public.has_role(id, 'owner'));
create policy "owners delete" on public.organisations for delete to authenticated using (public.has_role(id, 'owner'));

create policy "members read" on public.memberships for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "owners change others" on public.memberships for update to authenticated
  using (public.has_role(organisation_id, 'owner') and user_id <> (select auth.uid()))
  with check (public.has_role(organisation_id, 'owner') and user_id <> (select auth.uid()));
create policy "owners remove others" on public.memberships for delete to authenticated
  using (public.has_role(organisation_id, 'owner') and user_id <> (select auth.uid()));

create policy "members read" on public.sites for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "owners write" on public.sites for all to authenticated using (public.has_role(organisation_id, 'owner')) with check (public.has_role(organisation_id, 'owner'));

create policy "members read" on public.activity_records for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "editors insert" on public.activity_records for insert to authenticated with check (public.has_role(organisation_id, 'editor'));
create policy "editors update" on public.activity_records for update to authenticated using (public.has_role(organisation_id, 'editor')) with check (public.has_role(organisation_id, 'editor'));
create policy "editors delete" on public.activity_records for delete to authenticated using (public.has_role(organisation_id, 'editor'));

create policy "read library and own overrides" on public.emission_factors for select to authenticated
  using (organisation_id is null or public.has_role(organisation_id, 'viewer'));
create policy "owners add overrides" on public.emission_factors for insert to authenticated
  with check (organisation_id is not null and public.has_role(organisation_id, 'owner') and is_sample = false);

create policy "anyone reads" on public.unit_conversions for select to anon, authenticated using (true);

create policy "members read" on public.results for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "editors write" on public.results for all to authenticated using (public.has_role(organisation_id, 'editor')) with check (public.has_role(organisation_id, 'editor'));

create policy "members read" on public.targets for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "owners write" on public.targets for all to authenticated using (public.has_role(organisation_id, 'owner')) with check (public.has_role(organisation_id, 'owner'));

create policy "members read" on public.actions for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "editors write" on public.actions for all to authenticated using (public.has_role(organisation_id, 'editor')) with check (public.has_role(organisation_id, 'editor'));

create policy "members read" on public.reports for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "editors insert" on public.reports for insert to authenticated with check (public.has_role(organisation_id, 'editor'));
create policy "owners delete" on public.reports for delete to authenticated using (public.has_role(organisation_id, 'owner'));

create policy "members read" on public.share_links for select to authenticated using (public.has_role(organisation_id, 'viewer'));
create policy "owners insert" on public.share_links for insert to authenticated with check (public.has_role(organisation_id, 'owner'));
create policy "owners revoke" on public.share_links for update to authenticated using (public.has_role(organisation_id, 'owner')) with check (public.has_role(organisation_id, 'owner'));

create policy "owners manage" on public.invites for all to authenticated using (public.has_role(organisation_id, 'owner')) with check (public.has_role(organisation_id, 'owner'));

create policy "members read" on public.audit_log for select to authenticated
  using ((organisation_id is null and table_name = 'emission_factors') or public.has_role(organisation_id, 'viewer'));

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select on public.unit_conversions to anon;
revoke insert, update, delete on public.audit_log from authenticated;
revoke update, delete on public.emission_factors from authenticated;

-- ---------------------------------------------------------------- functions

-- Imports one factor row. Adds version 1, or a new version when the value or source changed.
create function public.import_factor(
  p_key text, p_category text, p_region text, p_year integer, p_unit text, p_method text, p_value numeric,
  p_source_name text, p_source_url text, p_source_ref text, p_publication_year integer, p_retrieved_on date, p_licence text
) returns void language plpgsql set search_path = '' as $$
declare cur public.emission_factors;
begin
  select * into cur from public.emission_factors where factor_key = p_key order by version desc limit 1;
  if found and cur.kg_co2e_per_unit = p_value and cur.source_name = p_source_name then
    return;
  end if;
  insert into public.emission_factors (id, factor_key, version, category, region, year, unit, method, kg_co2e_per_unit,
    source_name, source_url, source_ref, publication_year, retrieved_on, licence)
  values (p_key || '@' || coalesce(cur.version + 1, 1), p_key, coalesce(cur.version + 1, 1), p_category, p_region, p_year,
    p_unit, p_method, p_value, p_source_name, p_source_url, p_source_ref, p_publication_year, p_retrieved_on, p_licence);
end $$;
revoke execute on function public.import_factor from public, anon, authenticated;

-- A company's own factor (for example its electricity supplier's figure). Owner only, source required.
create function public.save_factor_override(
  p_org uuid, p_factor_key text, p_category text, p_region text, p_year integer, p_unit text, p_method text,
  p_value numeric, p_source_name text, p_source_url text, p_notes text
) returns text language plpgsql set search_path = '' as $$
declare v integer; k text; new_id text;
begin
  if not public.has_role(p_org, 'owner') then raise exception 'not allowed'; end if;
  if coalesce(trim(p_source_name), '') = '' then raise exception 'source required'; end if;
  k := coalesce(p_factor_key, 'org-' || p_org || '/' || p_category || '/' || p_region || '/' || p_unit || '/' || coalesce(p_method, 'any'));
  if k not like 'org-' || p_org || '/%' then raise exception 'not allowed'; end if;
  select coalesce(max(version), 0) + 1 into v from public.emission_factors where factor_key = k;
  new_id := k || '@' || v;
  insert into public.emission_factors (id, factor_key, version, organisation_id, category, region, year, unit, method,
    kg_co2e_per_unit, source_name, source_url, notes, publication_year, retrieved_on)
  values (new_id, k, v, p_org, p_category, p_region, p_year, p_unit, p_method, p_value, p_source_name, p_source_url,
    p_notes, p_year, current_date);
  return new_id;
end $$;

-- Saves an activity and its results in one transaction. Results come from the TypeScript engine.
create function public.save_activity(p_activity jsonb, p_results jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare a public.activity_records; aid uuid;
begin
  a := jsonb_populate_record(null::public.activity_records, p_activity);
  if a.id is null then
    insert into public.activity_records (organisation_id, site_id, category, quantity, unit, period_start, period_end,
      quality, region, evidence_path, notes, import_hash)
    values (a.organisation_id, a.site_id, a.category, a.quantity, a.unit, a.period_start, a.period_end, a.quality,
      a.region, a.evidence_path, a.notes, a.import_hash)
    on conflict (organisation_id, import_hash) do nothing
    returning id into aid;
    if aid is null then return null; end if; -- duplicate import
  else
    update public.activity_records set site_id = a.site_id, category = a.category, quantity = a.quantity, unit = a.unit,
      period_start = a.period_start, period_end = a.period_end, quality = a.quality, region = a.region,
      evidence_path = a.evidence_path, notes = a.notes
    where id = a.id returning id into aid;
    if aid is null then raise exception 'not found'; end if;
  end if;
  delete from public.results where activity_id = aid;
  insert into public.results (organisation_id, activity_id, factor_id, factor_key, factor_version, factor_value, scope,
    method, quantity, unit, kg_co2e, note)
  select a.organisation_id, aid, r.factor_id, r.factor_key, r.factor_version, r.factor_value, r.scope, r.method,
    r.quantity, r.unit, r.kg_co2e, r.note
  from jsonb_populate_recordset(null::public.results, p_results) r;
  return aid;
end $$;

-- Replaces the results of one activity (used by recalculation).
create function public.replace_results(p_activity uuid, p_results jsonb)
returns void language plpgsql set search_path = '' as $$
declare org uuid;
begin
  select organisation_id into org from public.activity_records where id = p_activity;
  if org is null or not public.has_role(org, 'editor') then raise exception 'not allowed'; end if;
  delete from public.results where activity_id = p_activity;
  insert into public.results (organisation_id, activity_id, factor_id, factor_key, factor_version, factor_value, scope,
    method, quantity, unit, kg_co2e, note)
  select org, p_activity, r.factor_id, r.factor_key, r.factor_version, r.factor_value, r.scope, r.method,
    r.quantity, r.unit, r.kg_co2e, r.note
  from jsonb_populate_recordset(null::public.results, p_results) r;
end $$;

create function public.create_organisation(
  p_name text, p_country text, p_employees integer, p_revenue numeric, p_currency text,
  p_reporting_year integer, p_base_year integer, p_sites jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare org uuid; s jsonb;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into public.organisations (name, country, employees, revenue, currency, reporting_year, base_year)
  values (p_name, p_country, p_employees, p_revenue, coalesce(p_currency, 'EUR'), p_reporting_year, p_base_year)
  returning id into org;
  insert into public.memberships (organisation_id, user_id, role) values (org, auth.uid(), 'owner');
  for s in select * from jsonb_array_elements(coalesce(p_sites, '[]'::jsonb)) loop
    insert into public.sites (organisation_id, name, country) values (org, s->>'name', s->>'country');
  end loop;
  return org;
end $$;

create function public.accept_invite(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare inv public.invites;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into inv from public.invites where code = p_code and accepted_at is null and expires_at > now() for update;
  if not found then raise exception 'invite not valid'; end if;
  insert into public.memberships (organisation_id, user_id, role) values (inv.organisation_id, auth.uid(), inv.role)
  on conflict (organisation_id, user_id) do nothing;
  update public.invites set accepted_by = auth.uid(), accepted_at = now() where id = inv.id;
  return inv.organisation_id;
end $$;

-- Team list with emails (auth.users is not readable from the browser).
create function public.org_members(p_org uuid)
returns table (user_id uuid, email text, role public.member_role, is_anonymous boolean)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, m.role, coalesce(u.is_anonymous, false)
  from public.memberships m join auth.users u on u.id = m.user_id
  where m.organisation_id = p_org and public.has_role(p_org, 'viewer')
  order by m.created_at
$$;

-- Read-only access for outside readers: returns only the frozen snapshot, or null.
create function public.get_shared_report(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.snapshot from public.share_links l join public.reports r on r.id = l.report_id
  where l.token = p_token and l.revoked_at is null and l.expires_at > now()
$$;
grant execute on function public.get_shared_report to anon, authenticated;

-- Deletes the caller's account. Companies where they are the only owner are deleted with it.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); orgs uuid[];
begin
  if uid is null then raise exception 'not signed in'; end if;
  select array_agg(m.organisation_id) into orgs from public.memberships m
  where m.user_id = uid and m.role = 'owner'
    and not exists (select 1 from public.memberships o where o.organisation_id = m.organisation_id and o.role = 'owner' and o.user_id <> uid);
  perform set_config('footnote.purge', 'on', true);
  perform set_config('footnote.skip_audit', 'on', true);
  delete from public.organisations where id = any(orgs);
  delete from public.audit_log where organisation_id = any(orgs);
  delete from auth.users where id = uid;
end $$;

-- ---------------------------------------------------------------- storage

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'text/csv'])
on conflict (id) do nothing;

-- Paths are <organisation_id>/<file>. Demo sandboxes cannot upload.
create policy "members read evidence" on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and public.has_role(((storage.foldername(name))[1])::uuid, 'viewer'));
create policy "editors upload evidence" on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and public.has_role(((storage.foldername(name))[1])::uuid, 'editor')
    and not exists (select 1 from public.organisations o where o.id = ((storage.foldername(name))[1])::uuid and o.is_demo));
create policy "editors delete evidence" on storage.objects for delete to authenticated
  using (bucket_id = 'evidence' and public.has_role(((storage.foldername(name))[1])::uuid, 'editor'));

-- ---------------------------------------------------------------- unit conversions (definitions, not factors)

insert into public.unit_conversions (from_unit, to_unit, multiplier, note) values
  ('MWh', 'kWh', 1000, '1 MWh = 1000 kWh'),
  ('GJ', 'kWh', 277.77777777777777, '1 GJ = 10^9 J / 3.6x10^6 J per kWh'),
  ('kg', 'tonnes', 0.001, '1 kg = 0.001 tonnes'),
  ('miles', 'km', 1.609344, '1 international mile = 1.609344 km'),
  ('pmiles', 'pkm', 1.609344, '1 passenger-mile = 1.609344 passenger-km'),
  ('m3', 'litres', 1000, '1 m3 = 1000 litres');

-- CSV import: many records in one call. Rows whose import key already exists are skipped.
create function public.import_activities(p_org uuid, p_rows jsonb) returns integer
language plpgsql set search_path = '' as $$
declare r jsonb; n integer := 0; aid uuid;
begin
  if not public.has_role(p_org, 'editor') then raise exception 'not allowed'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    aid := public.save_activity((r -> 'activity') || jsonb_build_object('organisation_id', p_org), r -> 'results');
    if aid is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;
