begin;
select plan(23);

-- Two users. The sign-up trigger gives each of them settings and default categories.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.test'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.test');

-- Seed rows for B as the table owner, and remember B's ids for the cross-user checks.
insert into public.transactions (id, user_id, kind, amount_paise, category_id, occurred_on, upi_ref)
select '00000000-0000-0000-0000-0000000000b1', c.user_id, 'expense', 28000, c.id, '2026-12-14', 'UPI-SHARED-REF'
from public.categories c
where c.user_id = '00000000-0000-0000-0000-00000000000b' and c.name = 'Food';

select set_config('test.b_cat', (
  select id::text from public.categories
  where user_id = '00000000-0000-0000-0000-00000000000b' and name = 'Food'), true);
select set_config('test.a_cat', (
  select id::text from public.categories
  where user_id = '00000000-0000-0000-0000-00000000000a' and name = 'Food'), true);

-- structure ------------------------------------------------------------------
select is((select count(*)::int from public.user_settings), 2, 'sign-up creates a settings row per user');
select is((select count(*)::int from public.categories where user_id = '00000000-0000-0000-0000-00000000000a'), 8,
  'sign-up creates the 8 default categories');
select is((select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  'row level security is enabled on every public table');
select is(has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'), false,
  'signed-in users cannot call the sign-up function');

-- anonymous --------------------------------------------------------------------
set local role anon;
select throws_ok('select * from public.transactions', '42501', null, 'anon cannot read transactions');
reset role;

-- user A ---------------------------------------------------------------------
select set_config('request.jwt.claims',
  json_build_object('sub', '00000000-0000-0000-0000-00000000000a', 'role', 'authenticated')::text, true);
set local role authenticated;

select is((select count(*)::int from public.transactions), 0, 'A cannot see B''s transactions');
select is((select count(*)::int from public.categories), 8, 'A sees only their own categories');
select is((select count(*)::int from public.user_settings), 1, 'A sees only their own settings');

select lives_ok(
  $$insert into public.transactions (user_id, kind, amount_paise, category_id, occurred_on)
    values ('00000000-0000-0000-0000-00000000000a', 'expense', 14000,
            current_setting('test.a_cat')::uuid, '2026-12-15')$$,
  'A can insert their own transaction');

select throws_ok(
  $$insert into public.transactions (user_id, kind, amount_paise, occurred_on)
    values ('00000000-0000-0000-0000-00000000000b', 'expense', 100, '2026-12-15')$$,
  '42501', null, 'A cannot insert a row owned by B');

select is_empty(
  $$update public.transactions set note = 'hijack'
    where id = '00000000-0000-0000-0000-0000000000b1' returning 1$$,
  'A cannot update B''s transaction');
select is_empty(
  $$delete from public.transactions
    where id = '00000000-0000-0000-0000-0000000000b1' returning 1$$,
  'A cannot delete B''s transaction');

select throws_ok(
  $$update public.transactions set user_id = '00000000-0000-0000-0000-00000000000b'$$,
  '42501', null, 'A cannot hand their row to B');

select throws_ok(
  $$insert into public.transactions (user_id, kind, amount_paise, category_id, occurred_on)
    values ('00000000-0000-0000-0000-00000000000a', 'expense', 100,
            current_setting('test.b_cat')::uuid, '2026-12-15')$$,
  '23503', null, 'A cannot file a transaction under B''s category');

select throws_ok(
  $$insert into public.transactions (user_id, kind, amount_paise, occurred_on)
    values ('00000000-0000-0000-0000-00000000000a', 'expense', 0, '2026-12-15')$$,
  '23514', null, 'zero amounts are rejected');
select throws_ok(
  $$insert into public.transactions (user_id, kind, amount_paise, occurred_on)
    values ('00000000-0000-0000-0000-00000000000a', 'expense', -500, '2026-12-15')$$,
  '23514', null, 'negative amounts are rejected');

select lives_ok(
  $$insert into public.transactions (user_id, kind, amount_paise, occurred_on, upi_ref)
    values ('00000000-0000-0000-0000-00000000000a', 'expense', 500, '2026-12-15', 'UPI-SHARED-REF')$$,
  'the same UPI reference is allowed for a different user');
select throws_ok(
  $$insert into public.transactions (user_id, kind, amount_paise, occurred_on, upi_ref)
    values ('00000000-0000-0000-0000-00000000000a', 'expense', 500, '2026-12-15', 'UPI-SHARED-REF')$$,
  '23505', null, 'a UPI reference cannot be imported twice for one user');

select is((select count(*)::int from public.month_category_spend where user_id <> '00000000-0000-0000-0000-00000000000a'),
  0, 'the spend view only shows A''s rows');

select throws_ok(
  $$delete from public.user_settings$$, '42501', null, 'settings cannot be deleted directly');
select throws_ok(
  $$insert into public.months (user_id, month) values ('00000000-0000-0000-0000-00000000000a', '2026-12-15')$$,
  '23514', null, 'months must start on the 1st');
select throws_ok(
  $$insert into public.budgets (user_id, month, category_id, limit_paise, percent)
    values ('00000000-0000-0000-0000-00000000000a', '2026-12-01', current_setting('test.a_cat')::uuid, 100, 10)$$,
  '23514', null, 'a budget is either a fixed limit or a percentage, not both');

reset role;

-- account deletion ----------------------------------------------------------------
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
select is(
  (select count(*)::int from public.transactions where user_id = '00000000-0000-0000-0000-00000000000a')
  + (select count(*)::int from public.categories where user_id = '00000000-0000-0000-0000-00000000000a')
  + (select count(*)::int from public.user_settings where user_id = '00000000-0000-0000-0000-00000000000a'),
  0, 'deleting the account removes every row the user owned');

select * from finish();
rollback;
