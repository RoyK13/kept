-- Checks for the FD rates and mutual fund tables. They are created by supabase/fd_rates.sql and
-- supabase/mf_navs.sql, so this test loads both first (run from the repository root, as scripts/db/test.sh does).
-- NOT YET RUN: it was written without a Postgres available. Run scripts/db/test.sh and fix anything it finds.
begin;
\i supabase/fd_rates.sql
\i supabase/mf_navs.sql
select plan(14);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');

insert into public.fd_rates (bank, label, general_pct, kind, source_url) values ('t', 'Test Bank', 6.5, 'headline', 'https://example.test');
insert into public.mf_schemes (code, name, nav, nav_date) values ('900001', 'Test Fund', 10.0000, '2026-12-14');
insert into public.mf_watchlist (user_id, scheme_code, units) values
  ('00000000-0000-0000-0000-00000000000b', '900001', 5);

select is((select count(*)::int from pg_tables where schemaname = 'public' and tablename in ('fd_rates','mf_schemes','mf_watchlist') and rowsecurity), 3,
  'row level security is on for all three tables');

-- the previous NAV trigger (run as the table owner, before switching roles)
update public.mf_schemes set nav = 11.0000, nav_date = '2026-12-15' where code = '900001';
select is((select prev_nav from public.mf_schemes where code = '900001'), 10.0000::numeric, 'a newer NAV date keeps the old NAV as the previous one');
select is((select prev_nav_date from public.mf_schemes where code = '900001'), '2026-12-14'::date, 'and its date');
update public.mf_schemes set nav = 11.0000, nav_date = '2026-12-15' where code = '900001';
select is((select prev_nav from public.mf_schemes where code = '900001'), 10.0000::numeric, 'running the same date again changes nothing');

-- anonymous visitors see nothing
set local role anon;
select throws_ok($$select * from public.fd_rates$$, '42501', null, 'anon cannot read FD rates');
select throws_ok($$select * from public.mf_schemes$$, '42501', null, 'anon cannot read fund NAVs');
reset role;

-- user A
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);
set local role authenticated;

select is((select count(*)::int from public.fd_rates where bank = 't'), 1, 'a signed-in user can read FD rates');
select is((select count(*)::int from public.mf_schemes where code = '900001'), 1, 'a signed-in user can read fund NAVs');
select throws_ok($$insert into public.fd_rates (bank, label, kind, source_url) values ('x','X','link','u')$$, '42501', null, 'a user cannot write FD rates');
select throws_ok($$update public.mf_schemes set nav = 1 where code = '900001'$$, '42501', null, 'a user cannot change a NAV');
select is((select count(*)::int from public.mf_watchlist), 0, 'A cannot see B''s watchlist');
select lives_ok($$insert into public.mf_watchlist (scheme_code, units) values ('900001', 2)$$, 'A can add a fund to their own watchlist');
select is_empty($$update public.mf_watchlist set units = 99 where user_id = '00000000-0000-0000-0000-00000000000b' returning 1$$, 'A cannot change B''s units');
select throws_ok($$insert into public.mf_watchlist (user_id, scheme_code) values ('00000000-0000-0000-0000-00000000000b', '900001')$$, '42501', null, 'A cannot add to B''s watchlist');

select * from finish();
rollback;
