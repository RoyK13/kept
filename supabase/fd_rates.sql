-- FD rates table, read by every signed-in user and written only by the fd-rates edge function.
-- Run this yourself in the Supabase SQL editor. It does not touch any other table.

create table if not exists public.fd_rates (
  bank           text primary key,
  label          text not null,
  general_pct    numeric(5,2),
  senior_pct     numeric(5,2),
  kind           text not null default 'link' check (kind in ('full', 'headline', 'link')),
  detail         jsonb not null default '[]'::jsonb,
  effective_text text,
  note           text,
  source_url     text not null,
  fetched_at     timestamptz
);

alter table public.fd_rates enable row level security;

-- Anyone signed in can read. There are no insert, update or delete policies, so only the
-- service role (which the edge function uses) can change rows.
drop policy if exists fd_rates_read on public.fd_rates;
create policy fd_rates_read on public.fd_rates for select to authenticated using (true);

-- Banks that are listed as a link only, with no rate shown.
-- CHECK these two addresses open the right rates pages before you rely on them.
insert into public.fd_rates (bank, label, kind, source_url, note) values
  ('axis', 'Axis Bank', 'link', 'https://www.axis.bank.in/', 'Kept cannot read this bank''s rates. See the bank''s own page.'),
  ('post-office', 'Post Office', 'link', 'https://www.indiapost.gov.in/', 'Post Office deposit rates are set by the Government each quarter. See the official page.')
on conflict (bank) do nothing;

-- The weekly schedule. Needs the pg_cron and pg_net extensions (Database > Extensions).
-- Before running this part, replace YOUR_PROJECT_REF and YOUR_CRON_SECRET. The secret is a long random
-- value you make up, and the same value must be set on the function:
--   supabase secrets set CRON_SECRET=that-value
-- Do not commit this file with the real secret filled in.
--
-- select cron.schedule('kept-fd-rates-weekly', '30 2 * * 1', $$
--   select net.http_post(
--     url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/fd-rates',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR_CRON_SECRET')
--   );
-- $$);
