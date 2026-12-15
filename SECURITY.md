# Security and privacy

## Model
- **No bank access.** Kept never asks for bank logins or card numbers and does not link to accounts. Users enter their own transactions.
- **Row-level security on every table.** Policies allow a user to touch only rows where `user_id = auth.uid()`, for both reads and writes. Composite foreign keys `(category_id, user_id)` stop a row from pointing at another user's category.
- **Tested.** `supabase/tests/database/rls.test.sql` checks cross-user select, insert, update and delete on every table, plus constraints (positive amounts, one of limit or percent). A mutation check (loosening a policy) makes it fail.
- **One `SECURITY DEFINER` function**, `handle_new_user`, which seeds settings and default categories. It sets an empty `search_path` and execute is revoked from API roles. Views use `security_invoker`.
- **Browser holds the anon key only.** The service-role key exists only in the `delete-account` Edge Function's environment. It must never appear in a `VITE_` variable or the repository.
- **Money is integer paise.** No float rounding errors.
- **CSV export is formula-safe.** Cells beginning with `=`, `+`, `-`, `@`, tab or carriage return are prefixed so spreadsheets do not run them.
- **Data portability and deletion.** Settings → Your data exports everything and deletes the account, which cascades to all rows.

## Not yet verified
The Supabase client code and the `delete-account` function have not been run against a live project. Test them (including that a second account cannot see the first's data through the API) before launch.

## Before launch
Enable email confirmation, leaked-password protection and rate limits in Supabase Auth; add a Content-Security-Policy and standard security headers at the host; consider MFA.

## Reporting
Please report vulnerabilities privately to the maintainer rather than in a public issue.
