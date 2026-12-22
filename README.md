# Kept

**Live site: [kept-2td.pages.dev](https://kept-2td.pages.dev)**

Kept is a free budgeting web app for people whose income changes from month to month: freelancers, gig workers, small business owners and anyone paid on an uneven schedule. Instead of a balance, it shows one number: **how much is safe to spend today**, after bills, savings and tax have been set aside.

It is India first. Amounts are in rupees and grouped the Indian way (₹1,25,000). There is no bank linking. You type in what you spend, or import a statement you downloaded yourself, and Kept never sees a bank login or a card number.

## Why Kept is different

Most budgeting apps are built for a steady salary: a fixed budget, the same bills, the same income each month. That breaks down when income moves. Kept makes different choices, and each one has a cost that is stated below.

| Common in finance apps                                     | What Kept does instead                                                                                                                                                                                                    | The trade-off                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Link your bank account so transactions appear on their own | No bank access at all. No bank credentials, no card numbers, no account aggregator. You add spending by typing a line like `lunch 280 yesterday`, sharing a UPI payment into the app, or importing a CSV or PDF statement | More manual than a linked account. Entering things takes a few seconds each                              |
| Show a balance or a category pie chart                     | Show one daily figure: carried over, plus income so far, minus spent, minus bills still due, minus what you set aside for savings and tax, divided by the days left                                                       | The figure is cautious by design. It rounds down to whole rupees so it never promises more than there is |
| Assume the same budget every month                         | Budgets can be a fixed amount or a percentage of that month's income. Income you record each month sets the budget, so a slow month shrinks it on its own                                                                 | Income has to be recorded, since Kept cannot see your bank                                               |
| Treat bills as monthly                                     | Bills can repeat every 1, 3, 6 or 12 months. A yearly insurance premium only reduces safe-to-spend in the month it falls due, and its monthly share is shown separately                                                   | One more field when adding a bill                                                                        |
| Ignore tax until filing time                               | Set a percentage of each income to put aside for tax. It is taken out of the daily figure as income arrives                                                                                                               | The percentage is yours to choose. Kept does not compute your tax                                        |
| Plan only for the current month                            | A lean-month view shows how long your savings last if income halves, stops or drops to your lowest recent month, with spending as usual or with bills only                                                                | Needs at least two months of data to be useful                                                           |
| Count every transaction as spending                        | Card bill payments and transfers between your own accounts can be marked "not counted", and are suggested automatically on import, so money is not counted twice                                                          | The suggestion is a text match. You can always change it                                                 |
| Lock features behind a subscription                        | Every feature is free. There are no ads and no data sales                                                                                                                                                                 | Run by one person, so there is no support team                                                           |
| Keep your data as the product                              | Export everything as JSON or transactions as CSV, and delete the account from Settings, which removes every row                                                                                                           | None                                                                                                     |

Kept is also built to be checked. The money maths is plain functions with unit tests (152 tests in all). The database rules that keep one user from reading another's rows are tested too. Both are described under [Quality checks](#quality-checks), along with what has not yet been verified.

### What Kept does not do

Being clear about limits is part of being trustworthy.

- It is **not investment or tax advice**. The FD and mutual fund pages show public information only.
- It does **not** read SMS, link to banks or move money.
- It does **not** categorise with AI. Categories are yours, and Kept remembers a correction for the same merchant. The only AI is in Ask AI, and it just matches a typed question to an answer.
- Statement import covers the layouts it has been tested on. Check the preview before saving.
- There is **no native app** and no push reminders. It is a website that can be installed to a phone's home screen.
- It is built for rupees and Indian conventions. Other currencies are not supported yet.

## Features

- **Safe to spend today**, with a pace check (On pace, A little above pace, Behind) and a savings cushion in months.
- **Quick add**: type `lunch 280 yesterday` or use the phone keypad. An undo toast follows every save.
- **Activity**: search, filter, edit and delete. A "Needs a category" inbox collects the rest. Entries can be marked not counted, and pending, failed or reversed payments are labelled.
- **Budgets**: fixed or a share of income, optional rollover, copy last month. Custom categories can be added, renamed and deleted.
- **Bills** with due dates that repeat monthly, every 3 or 6 months, or yearly.
- **Savings goals** with a target, a saved amount, a date, and the monthly amount needed.
- **Tax set-aside**: a percentage of each income held back from the daily figure.
- **If income drops**: a lean-month view of savings runway.
- **Statement import**: CSV and PDF, with transfers and card bills switched off by default.
- **UPI share target**: share a payment from a UPI app into Kept, once it is installed to the home screen.
- **FD rates**: current fixed deposit rates from public sources, refreshed weekly, with an estimate of interest on your idle savings before and after tax.
- **Mutual fund NAVs**: daily NAVs from AMFI's official file for a watchlist you choose, with optional unit counts for a holdings total. Information only.
- **Works offline**: the app opens with no internet and shows the figures last loaded on that device. Expenses and income can be added offline and sync when you reconnect. Other changes need a connection.
- **Ask AI**: a chat that answers questions about the app, and suggests how much to save and spend from your own figures (20% of income by default, adjustable).
- **Your data**: export everything, delete the account, light, dark or automatic theme.

## Architecture

Kept is a static single-page app talking directly to Supabase. Two small scheduled functions fetch public data, one function handles account deletion, and one Cloudflare function serves the help chat.

```mermaid
flowchart LR
  U[Browser or installed home-screen app] -->|static files| CF[Cloudflare Pages]
  U -->|sign-in, anon key| AUTH[Supabase Auth<br/>email and Google]
  U -->|reads and writes, row-level security| DB[(Supabase Postgres)]
  U -->|delete my account| DEL[Edge function<br/>delete-account]
  DEL -->|service role, own environment only| DB
  CRON[pg_cron] -->|weekly| FD[Edge function<br/>fd-rates]
  CRON -->|daily| MF[Edge function<br/>mf-navs]
  FD -->|writes shared rates| DB
  MF -->|writes shared NAVs| DB
  AMFI[AMFI public NAV file] --> MF
  BANKS[Public bank rate pages] --> FD
  U -->|typed help question| HELP[Pages function<br/>api/help]
  HELP -->|checks the sign-in| AUTH
  HELP -->|which topic is this?| AI[Workers AI]
  GH[GitHub push to main] -->|Actions: test, build| CF
```

### The four layers

1. **Pure finance logic** in `src/lib/finance`. Safe-to-spend, pace, cushion, goals and the lean-month runway are plain TypeScript functions with no React and no network. They take data in and return numbers, which is why they can be tested exhaustively.
2. **Parsers** in `src/lib/parse` and `src/lib/fd`. Quick-add text, UPI share payloads, CSV and PDF statements, AMFI files and bank rate pages are turned into typed records here, again with tests.
3. **A store interface** in `src/data/store.ts`, with two implementations: `supabaseStore.ts` for real accounts and `demoStore.ts`, an in-memory one used by the tests and the demo scripts. Screens only talk to the interface through TanStack Query hooks in `hooks.ts`, so the backend can change without touching the screens.
4. **Pages and features** in `src/pages` and `src/features`, built with React 19, Tailwind v4 and Chart.js.

### Help chat

The AI never writes what you read. It is given the typed question and a list of topics, and may only answer with a topic id (`functions/api/help.ts`). Anything else it says is thrown away. The text for each topic is fixed (`src/features/help/topics.ts`), and answers about your money are plain functions run on your device (`src/features/help/money.ts`), so no figure is sent to the AI. It has no access to the database, the code or any key, so there is nothing private for it to reveal. The worst it can do is pick the wrong answer.

It runs on Cloudflare's free Workers AI allowance. When that is used up for the day, typed questions wait until tomorrow and the listed questions keep working.

### Data model

Every user-owned table has a `user_id` and a row-level security policy that allows a user to read and write only their own rows.

| Table                    | Holds                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| `user_settings`          | Currency, savings, monthly set-aside, tax percentage, budget mode                                |
| `months`                 | Expected income and carried-over amount for each month                                           |
| `transactions`           | Amount in paise, category, date, status (completed, pending, failed, reversed, excluded), source |
| `categories`             | Per-user categories, with composite keys so a row can never point at someone else's category     |
| `budgets`                | Fixed or percentage limits per category per month                                                |
| `bills`                  | Amount, due day, and how often it repeats                                                        |
| `goals`                  | Target, saved amount, optional date                                                              |
| `merchant_rules`         | Remembered merchant to category corrections                                                      |
| `mf_watchlist`           | Funds a user follows, and optional unit counts                                                   |
| `fd_rates`, `mf_schemes` | Shared public data, readable by signed-in users and written only by the scheduled functions      |

### Offline

A service worker, generated at build time, keeps the app's own files. The last loaded figures are saved in the browser's local storage for the signed-in user (`src/data/offlineCache.ts`), erased on sign-out, and never include demo data. New expenses and income wait in an outbox on the device (`src/data/outbox.ts`), each with an id made there so a retry cannot add it twice. Every other write is refused offline (`src/data/offline.ts`), so nothing looks saved when it is not.

### Money is integers

Every amount is stored and calculated as integer **paise**, never as a floating point number, so there are no rounding drifts. Rounding only happens when the per-day figure is shown, and it always rounds down.

### Security model

- The browser holds only Supabase's public **anon** key. The **service-role** key exists only inside the Edge Functions' own environment and is never in the repository, a `VITE_` variable or the built files.
- The deploy workflow refuses to publish a build that contains `service_role` or a Google client secret.
- Row-level security is on for every table and tested. See [SECURITY.md](SECURITY.md).
- CSV export is formula-safe. Cells starting with `=`, `+`, `-` or `@` are prefixed so spreadsheets do not run them.
- Hosting headers set `nosniff`, a strict referrer policy and `X-Frame-Options: DENY`. Not yet added: a Content-Security-Policy.

### Deployment

Pushing to `main` on GitHub runs `.github/workflows/deploy.yml`: install, type check, tests, build, a scan of the build for secrets, then deploy to the Cloudflare Pages project. A failing test or a missing setting stops the deploy and leaves the live site as it was. Database changes are not part of this. They are plain SQL files that are run by hand in the Supabase SQL editor. See [DEPLOY.md](DEPLOY.md).

## Run it locally

You need Node.js (the deploy workflow uses version 24).

```bash
npm install
npm run dev
```

With no `.env`, there is no backend and sign-in is unavailable. To use real accounts, copy `.env.example` to `.env` and fill in your Supabase project URL and **anon** key. Never put the service-role key in any `VITE_` variable.

## Set up your own Supabase project

1. Create a project at supabase.com.
2. In the SQL editor, run the core tables and policies, then each file in `supabase/` that you need, in this order: `transactions_excluded.sql`, `tax_set_aside.sql`, `bills_repeat.sql`, `goals.sql`, `fd_rates.sql`, `mf_navs.sql`. Each file says what it adds, and the app keeps working without the optional ones.
3. In Auth settings, turn on email confirmation and leaked-password protection. To offer Google sign-in, add the Google provider and your site address under Redirect URLs.
4. Deploy the functions: `npx supabase functions deploy delete-account`, `fd-rates` and `mf-navs`. Set a secret for the scheduled ones, and fill in the commented `cron.schedule` calls at the end of `fd_rates.sql` and `mf_navs.sql` with your own project reference and secret.
5. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then `npm run build` and host `dist/` on any static host that serves `index.html` for unknown paths (see `public/_redirects`).

## Quality checks

| Command                                | What it does                                                                                                                                                                       |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck` and `npm run lint` | Types and lint                                                                                                                                                                     |
| `npm test`                             | 157 unit and component tests across 23 files: money maths, bills that repeat, tax set-aside, goals, lean-month runway, quick-add, statement and share parsing, help chat, dashboard and pages |
| `npm run db:test`                      | pgTAP tests for row-level security and the data constraints. Needs Postgres 16 with pgTAP                                                                                          |
| `npm run e2e`                          | Browser run of the demo flows at 1440 and 390 wide, light and dark                                                                                                                 |
| `npm run a11y`                         | axe-core accessibility scan of every page in both themes                                                                                                                           |

### What has been checked and what has not

Said plainly, so nobody relies on more than is true.

- **Checked:** type check and all 152 tests run on every push before deploy. The live site has been loaded and used with a real Google sign-in.
- **Not run against a live database in tests:** the database test files `goals.test.sql` and `rates_funds.test.sql` were written but have not been run, because no local Postgres was available. The core row-level security tests are in `rls.test.sql`.
- **Not verified:** how well the live AI model matches typed questions (the tests use a stand-in), email sign-up and its confirmation link, and statement import against a wide range of real bank PDFs.
- **Not in this repository:** the SQL for the core tables was run from the original build specification, so a fresh set-up needs it supplied. `scripts/db/test.sh` also expects a `supabase/migrations` folder that does not exist yet.
- `npm audit` reports findings in development tooling (the PWA plugin chain). These do not ship in the app bundle.

## Project layout

```
src/
  lib/finance/     safe-to-spend, pace, cushion, goals, lean-month maths (pure, tested)
  lib/parse/       quick-add, UPI share, statement and PDF parsing
  lib/fd/          FD rate and mutual fund NAV parsing and insight
  data/            store interface, Supabase store, demo store, query hooks
  features/        overview, goals, import, transactions, add, auth, help
  pages/           Overview, Activity, Budgets, Settings, FD rates, Funds, Share, Privacy, Terms
  components/      layout and UI building blocks
supabase/          SQL files, edge functions (delete-account, fd-rates, mf-navs), pgTAP tests
functions/         Cloudflare Pages function for the help chat (settings in wrangler.toml)
public/            manifest, icons, hosting headers and redirects
docs/design/       the design drawings the UI was built from
e2e/               browser scripts
```

## More

- [DEPLOY.md](DEPLOY.md): hosting, automatic deploys and database updates
- [SECURITY.md](SECURITY.md): the security model and how to report a problem
- Contact: 13kaustav@gmail.com
