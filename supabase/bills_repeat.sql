-- Lets a bill repeat every 3, 6 or 12 months instead of only every month. Run this yourself in the
-- Supabase SQL editor. Existing bills stay monthly. Safe to run again.
alter table public.bills add column if not exists every_months smallint not null default 1;
alter table public.bills add column if not exists due_month smallint;

alter table public.bills drop constraint if exists bills_every_months_check;
alter table public.bills add constraint bills_every_months_check check (every_months in (1, 3, 6, 12));

alter table public.bills drop constraint if exists bills_due_month_check;
alter table public.bills add constraint bills_due_month_check
  check (due_month is null or (due_month between 1 and 12));

-- A bill that is not monthly needs the month it falls in.
alter table public.bills drop constraint if exists bills_repeat_needs_month_check;
alter table public.bills add constraint bills_repeat_needs_month_check
  check (every_months = 1 or due_month is not null);
