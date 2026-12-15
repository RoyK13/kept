-- Checks for the savings goals table, created by supabase/goals.sql (run from the repository root).
-- NOT YET RUN: written without a Postgres available. Run scripts/db/test.sh and fix anything it finds.
begin;
\i supabase/goals.sql
select plan(9);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'ga@example.test'),
  ('00000000-0000-0000-0000-0000000000b1', 'gb@example.test');
insert into public.goals (user_id, name, target_paise) values
  ('00000000-0000-0000-0000-0000000000b1', 'B goal', 100000);

select is((select rowsecurity from pg_tables where schemaname = 'public' and tablename = 'goals'), true, 'row level security is on');

set local role anon;
select throws_ok($$select * from public.goals$$, '42501', null, 'anon cannot read goals');
reset role;

select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-0000000000a1', 'role', 'authenticated')::text, true);
set local role authenticated;

select is((select count(*)::int from public.goals), 0, 'A cannot see B''s goal');
select lives_ok($$insert into public.goals (name, target_paise, saved_paise) values ('Trip', 500000, 1000)$$, 'A can add a goal');
select is((select count(*)::int from public.goals), 1, 'and sees only their own');
select throws_ok($$insert into public.goals (name, target_paise) values ('Zero', 0)$$, '23514', null, 'a target of zero is refused');
select throws_ok($$insert into public.goals (user_id, name, target_paise) values ('00000000-0000-0000-0000-0000000000b1', 'Sneaky', 100)$$, '42501', null, 'A cannot add a goal for B');
select is_empty($$update public.goals set saved_paise = 5 where name = 'B goal' returning 1$$, 'A cannot change B''s goal');
select is_empty($$delete from public.goals where name = 'B goal' returning 1$$, 'A cannot delete B''s goal');

select * from finish();
rollback;
