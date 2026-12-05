-- Row-level security tests. Run with: supabase test db   (needs `supabase start`)
-- Two companies, an owner each, and a viewer in company A. Everything runs in one transaction
-- that is rolled back at the end.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ------------------------------------------------------------------ fixtures (as postgres)
insert into auth.users (id, email, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'owner-a@test.invalid', 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'owner-b@test.invalid', 'authenticated', 'authenticated'),
  ('33333333-3333-4333-8333-333333333333', 'viewer-a@test.invalid', 'authenticated', 'authenticated');
insert into public.organisations (id, name, country, reporting_year) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Company A', 'DE', 2026),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Company B', 'FR', 2026);
insert into public.memberships (organisation_id, user_id, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'owner'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333', 'viewer');
insert into public.sites (id, organisation_id, name, country) values
  ('a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Site A', 'DE'),
  ('b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Site B', 'FR');
insert into public.activity_records (id, organisation_id, site_id, category, quantity, unit, period_start, period_end, quality) values
  ('b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'electricity', 100, 'kWh', '2026-01-01', '2026-01-31', 'measured');

create function pg_temp.act_as(uid text) returns void language sql as $$
  select set_config('role', 'authenticated', true), set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true)
$$;

-- Runs a statement as the current role and returns how many rows it touched (RLS hides the rest).
create function pg_temp.affected(q text) returns int language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end
$$;

-- ------------------------------------------------------------------ owner of A
select pg_temp.act_as('11111111-1111-4111-8111-111111111111');

select is((select count(*) from public.organisations)::int, 1, 'an owner sees only their own company');
select is((select count(*) from public.activity_records where organisation_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')::int, 0, 'cannot read another company''s records');
select is((select count(*) from public.sites where organisation_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')::int, 0, 'cannot read another company''s sites');
select is((select count(*) from public.org_members('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'))::int, 0, 'cannot list another company''s members');
select throws_ok($$insert into public.sites (organisation_id, name, country) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Intruder', 'FR')$$, '42501', null, 'cannot add a site to another company');
select throws_ok($$insert into public.activity_records (organisation_id, site_id, category, quantity, unit, period_start, period_end, quality)
  values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', 'electricity', 1, 'kWh', '2026-02-01', '2026-02-28', 'measured')$$, '42501', null, 'cannot add records to another company');
select is(pg_temp.affected($$update public.activity_records set quantity = 0 where id = 'b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2'$$), 0, 'cannot change another company''s records');
select is(pg_temp.affected($$delete from public.organisations where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$), 0, 'cannot delete another company');
select throws_ok($$insert into public.memberships (organisation_id, user_id, role) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'owner')$$, '42501', null, 'cannot join another company by inserting a membership');

select lives_ok($$insert into public.activity_records (id, organisation_id, site_id, category, quantity, unit, period_start, period_end, quality)
  values ('a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'electricity', 1000, 'kWh', '2026-01-01', '2026-01-31', 'measured')$$, 'an owner can add records to their own company');
select ok(exists (select 1 from public.audit_log where record_id = 'a2a2a2a2-a2a2-4a2a-8a2a-a2a2a2a2a2a2' and action = 'insert'), 'the new record is in the audit trail');
select throws_ok($$delete from public.audit_log$$, '42501', null, 'the audit trail cannot be deleted');
select throws_ok($$update public.audit_log set action = 'update'$$, '42501', null, 'the audit trail cannot be edited');
select throws_ok($$update public.emission_factors set kg_co2e_per_unit = 0 where organisation_id is null$$, '42501', null, 'library factors cannot be edited in place');
select throws_ok($$delete from public.emission_factors where organisation_id is null$$, '42501', null, 'library factors cannot be deleted');
select throws_ok($$select public.import_factor('x', 'electricity', 'GB', 2026, 'kWh', null, 1, 'x', null, null, null, null, null)$$, '42501', null, 'clients cannot call the factor import function');
select throws_ok($$select public.create_demo_sandbox()$$, null, null, 'a signed-in, non-anonymous user cannot create a demo sandbox');

-- Share links: frozen snapshot readable by anyone with a valid token, nothing else.
insert into public.reports (id, organisation_id, year, language, snapshot) values ('a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2026, 'en', '{"version":1}');
insert into public.share_links (organisation_id, report_id, token, expires_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3', 'valid-token-for-tests', now() + interval '1 day'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3', 'expired-token-for-tests', now() - interval '1 day');
insert into public.share_links (organisation_id, report_id, token, expires_at, revoked_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3', 'revoked-token-for-tests', now() + interval '1 day', now());

-- ------------------------------------------------------------------ viewer of A
select pg_temp.act_as('33333333-3333-4333-8333-333333333333');
select is((select count(*) from public.activity_records where organisation_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')::int, 1, 'a viewer can read their company''s records');
select throws_ok($$insert into public.activity_records (organisation_id, site_id, category, quantity, unit, period_start, period_end, quality)
  values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1', 'electricity', 1, 'kWh', '2026-03-01', '2026-03-31', 'measured')$$, '42501', null, 'a viewer cannot add records');
select is(pg_temp.affected($$update public.organisations set name = 'Renamed' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'$$), 0, 'a viewer cannot change the company');
select throws_ok($$insert into public.share_links (organisation_id, report_id, expires_at) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a3a3a3a3-a3a3-4a3a-8a3a-a3a3a3a3a3a3', now() + interval '1 day')$$, '42501', null, 'a viewer cannot create share links');

-- ------------------------------------------------------------------ anonymous reader
reset role;
select set_config('role', 'anon', true), set_config('request.jwt.claims', '{"role":"anon"}', true);
select isnt(public.get_shared_report('valid-token-for-tests'), null, 'a valid share link returns the snapshot');
select is(public.get_shared_report('expired-token-for-tests'), null, 'an expired share link returns nothing');
select is(public.get_shared_report('revoked-token-for-tests'), null, 'a revoked share link returns nothing');

select * from finish();
rollback;
