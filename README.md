# Kept

A personal finance dashboard for people with unpredictable months. You type in what you spend; Kept tells you what is safe to spend today and whether the month is on pace. No bank linking, no bank credentials, every feature free.

Built with React 19, TypeScript, Vite, Tailwind v4, Chart.js, TanStack Query and Supabase (Auth, Postgres with row-level security, one Edge Function). India first: amounts are in rupees and grouped the Indian way (₹1,25,000).

## What is in this version (Core MVP)

- **Safe to spend**: carried over + income so far − spent − bills still due − set aside, shown per day.
- **Pace**: planned vs actual vs projected spending, with a plain status (On pace, A little above pace, Behind) and a savings cushion in months.
- **Quick add**: type `lunch 280 yesterday`, or use the phone keypad. Undo toast on every save.
- **Activity**: search, filter, edit, delete, and a "Needs a category" inbox. Correct a merchant once and Kept remembers it.
- **Budgets**: fixed amounts or a percentage of income, optional rollover, copy last month. **Bills** with due days.
- **Your data**: export everything (JSON) or transactions (CSV), delete the account, light/dark/auto theme.
- **Demo mode**: try it with sample data and no sign-up (kept in memory only; a reload resets it).

Not in this version: statement or UPI import, Share-to-Kept, SMS parsing, AI categorisation, receipts, goals, Account Aggregator. The database already has the columns they will need (`source`, `upi_ref`, `status`, `payee_raw`).

## Run it

```bash
npm install
npm run dev          # demo mode works with no backend
```

To use real accounts, copy `.env.example` to `.env` and fill in your Supabase project URL and **anon** key. Never put the service-role key in any `VITE_` variable.

## Connect a Supabase project

1. Create a project at supabase.com (or run `npx supabase start` locally; needs Docker).
2. Apply the schema: `npx supabase link --project-ref <ref>` then `npx supabase db push` (migration in `supabase/migrations/`).
3. In Auth settings turn on email confirmation and leaked-password protection.
4. Deploy the account-deletion function: `npx supabase functions deploy delete-account`. It uses the project's own service role from the function environment and checks the caller's token first.
5. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then `npm run build` and host `dist/` on any static host.

## Check it

| Command | What it does |
| --- | --- |
| `npm run typecheck` / `npm run lint` | types and lint |
| `npm test` | unit and component tests (finance maths, quick-add parser, dashboard, pages) |
| `npm run db:test` | 23 pgTAP tests proving one user cannot read or write another's rows (needs Postgres 16 with pgTAP; set `DATABASE_URL`) |
| `npm run e2e` | browser run of the demo flows at 1440 and 390 wide, light and dark (dev server must be running) |
| `npm run a11y` | axe-core WCAG 2.1 AA scan of every page in both themes (dev server must be running) |

## How money is handled

Amounts are integer paise everywhere, never floats. Rounding happens only when showing the per-day figure, which is floored to whole rupees so it never promises more than there is.

## Known gaps

- The Supabase store and the `delete-account` function are type-checked and follow the schema, but were **not run against a live Supabase** while building (no Docker and no route to the hosted service in the build sandbox). Test sign-up, sync and deletion on your project before relying on them.
- `vite-plugin-pwa` is installed but not configured yet, so there is no offline install.
- `npm audit` reports 4 moderate findings in dev tooling (vite-plugin-pwa → workbox → minimatch). They do not ship in the app bundle.
- Design drawings the UI was built from are in `docs/design/`.

See `SECURITY.md` for the security model.
