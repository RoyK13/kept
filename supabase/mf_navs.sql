-- Mutual fund NAVs and each person's watchlist. Run this yourself in the Supabase SQL editor.
-- It does not touch any other table.

-- Shared by everyone. Filled once a day by the mf-navs edge function from AMFI's official file.
create table if not exists public.mf_schemes (
  code       text primary key,
  name       text not null,
  fund_house text,
  category   text,
  plan       text,
  option     text,
  nav        numeric(14,4) not null,
  nav_date   date not null,
  updated_at timestamptz not null default now()
);

-- The previous NAV, so the app can show the change. Added after the first version of this file.
alter table public.mf_schemes add column if not exists prev_nav numeric(14,4);
alter table public.mf_schemes add column if not exists prev_nav_date date;

-- When a scheme gets a NAV with a newer date, keep the old one as the previous NAV. The edge function does not
-- send these two columns, so this trigger is the only thing that sets them. Same-date updates change nothing.
create or replace function public.mf_keep_previous_nav() returns trigger
language plpgsql set search_path = '' as $fn$
begin
  if new.nav_date > old.nav_date then
    new.prev_nav := old.nav;
    new.prev_nav_date := old.nav_date;
  else
    new.prev_nav := old.prev_nav;
    new.prev_nav_date := old.prev_nav_date;
  end if;
  return new;
end
$fn$;

drop trigger if exists mf_keep_previous_nav on public.mf_schemes;
create trigger mf_keep_previous_nav before update on public.mf_schemes
  for each row execute function public.mf_keep_previous_nav();

alter table public.mf_schemes enable row level security;
drop policy if exists mf_schemes_read on public.mf_schemes;
create policy mf_schemes_read on public.mf_schemes for select to authenticated using (true);
-- No insert, update or delete policies: only the service role (the edge function) can change rows.

-- Private to each person. Deleted with the account.
create table if not exists public.mf_watchlist (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  scheme_code text not null references public.mf_schemes (code) on delete cascade,
  added_at    timestamptz not null default now(),
  primary key (user_id, scheme_code)
);

-- Optional: how many units the person holds, so the app can show the value of the holding.
alter table public.mf_watchlist add column if not exists units numeric(16,4) check (units is null or units >= 0);

alter table public.mf_watchlist enable row level security;
drop policy if exists mf_watchlist_own_select on public.mf_watchlist;
drop policy if exists mf_watchlist_own_insert on public.mf_watchlist;
drop policy if exists mf_watchlist_own_delete on public.mf_watchlist;
drop policy if exists mf_watchlist_own_update on public.mf_watchlist;
create policy mf_watchlist_own_select on public.mf_watchlist for select to authenticated using (user_id = auth.uid());
create policy mf_watchlist_own_insert on public.mf_watchlist for insert to authenticated with check (user_id = auth.uid());
create policy mf_watchlist_own_delete on public.mf_watchlist for delete to authenticated using (user_id = auth.uid());
create policy mf_watchlist_own_update on public.mf_watchlist for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The daily schedule. Needs pg_cron and pg_net (Database > Extensions), already on if the FD schedule works.
-- Replace YOUR_PROJECT_REF and YOUR_CRON_SECRET in the SQL editor only. Do not commit the filled-in version.
-- AMFI publishes the day's NAVs late in the evening, so this runs at 00:30 India time.
--
-- select cron.schedule('kept-mf-navs-daily', '0 19 * * *', $$
--   select net.http_post(
--     url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/mf-navs',
--     headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR_CRON_SECRET')
--   );
-- $$);
