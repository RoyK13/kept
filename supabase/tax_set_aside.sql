-- Adds the "tax to set aside" percentage to each person's settings. Run this yourself in the Supabase SQL editor.
-- It only adds one column with a default of 0, so nothing changes for anyone until they set a percentage.
alter table public.user_settings
  add column if not exists tax_set_aside_percent numeric(5,2) not null default 0
  check (tax_set_aside_percent >= 0 and tax_set_aside_percent <= 60);
