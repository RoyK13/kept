-- Lets a transaction be marked "not counted" (a credit card bill payment, or a transfer between your own
-- accounts), so the same money is not counted twice. Run this yourself in the Supabase SQL editor.
-- It only widens the allowed values of transactions.status. No rows are changed.
--
-- The original table may limit status with a check constraint or with an enum type. This handles both.

do $$
declare
  c record;
  col record;
begin
  select data_type, udt_name into col
  from information_schema.columns
  where table_schema = 'public' and table_name = 'transactions' and column_name = 'status';

  if col.data_type = 'USER-DEFINED' then
    -- status is an enum: add the new value.
    execute format('alter type public.%I add value if not exists %L', col.udt_name, 'excluded');
  else
    -- status is text with a check constraint: replace the constraint with a wider one.
    for c in
      select conname from pg_constraint
      where conrelid = 'public.transactions'::regclass and contype = 'c'
        and pg_get_constraintdef(oid) ilike '%status%'
    loop
      execute format('alter table public.transactions drop constraint %I', c.conname);
    end loop;
    alter table public.transactions
      add constraint transactions_status_check
      check (status in ('completed', 'pending', 'failed', 'reversed', 'excluded'));
  end if;
end
$$;
