-- Savings goals: a name, a target amount, how much is saved so far, and an optional date.
-- Run this yourself in the Supabase SQL editor. It does not touch any other table. Safe to run again.
-- Each person sees only their own goals, and they are deleted with the account.
create table if not exists public.goals (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(btrim(name)) between 1 and 60),
  target_paise bigint not null check (target_paise > 0),
  saved_paise  bigint not null default 0 check (saved_paise >= 0),
  target_date  date,
  created_at   timestamptz not null default now()
);

create index if not exists goals_user_idx on public.goals (user_id);

alter table public.goals enable row level security;
drop policy if exists goals_own_select on public.goals;
drop policy if exists goals_own_insert on public.goals;
drop policy if exists goals_own_update on public.goals;
drop policy if exists goals_own_delete on public.goals;
create policy goals_own_select on public.goals for select to authenticated using (user_id = auth.uid());
create policy goals_own_insert on public.goals for insert to authenticated with check (user_id = auth.uid());
create policy goals_own_update on public.goals for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy goals_own_delete on public.goals for delete to authenticated using (user_id = auth.uid());
