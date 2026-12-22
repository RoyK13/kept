# Putting Kept online (Cloudflare Pages)

Kept is a static site plus Supabase, so hosting is only an upload of the `dist` folder.

## 1. Build

Run this in the `kept` folder. The build reads `.env`, which holds the public Supabase URL and
publishable key. Never put a service-role key in `.env`.

```powershell
npm run build
```

The folder to upload is `dist`. It already contains `_redirects` (sends every page to the app, so
`/share` works when opened directly) and `_headers` (security and cache headers).

## 2. Upload

1. Sign in at dash.cloudflare.com.
2. Open **Workers and Pages**, then **Create**, then the **Pages** tab, then **Upload assets**.
3. Name the project (for example `kept`). The address will be `https://<name>.pages.dev`.
4. Drag the contents of the `dist` folder in, then choose **Deploy**.

To update later, build again and use **Create deployment** on the same project.

## 3. Tell Supabase the new address

In the Supabase dashboard, open **Authentication**, then **URL Configuration**:

- Set **Site URL** to `https://<name>.pages.dev`.
- Add `https://<name>.pages.dev/**` to **Redirect URLs**.
- Keep `http://localhost:5173/**` there so local work still signs in.

## 4. Google sign-in

In Google Cloud, open the OAuth client and add `https://<name>.pages.dev` under **Authorised
JavaScript origins**. The redirect URI stays the Supabase callback address. Reset the client secret
that was pasted into a chat earlier, and paste the new one into the Supabase Google provider only.

## 5. Check it

- Open the address on a phone, sign in with email, and open `/share?text=Paid%20%E2%82%B9100%20to%20Test`.
- On Android Chrome, use the browser menu, then **Install app**. After that Kept appears in the
  Share menu of UPI apps. iPhone Safari does not support sharing to a web app, so paste the message
  on the Add screen instead.

## Before telling other people about it

- The Privacy page has no placeholders left. If you ever turn on Supabase backups, update the Backups line on it.
- The Terms page has no liability clause beyond "provided as is". Have a lawyer add one if you want a limit of liability.
- A domain you own is needed for Google verification and removes the pages.dev address.

## FD rates, weekly refresh

The FD rates screen reads a shared `fd_rates` table that a weekly job fills from each bank's own rates page.
Nothing here runs from the browser, and no service-role key goes anywhere near the app.

1. In the Supabase SQL editor, run `supabase/fd_rates.sql` (creates the table and read-only access).
   Check that the two link-only addresses in that file (Axis Bank and Post Office) open the right pages.
2. Choose a long random value for `CRON_SECRET` and set it on the function:
   `supabase secrets set CRON_SECRET=your-value`
3. Deploy the function without the gateway token check, because the schedule sends its own secret instead:
   `supabase functions deploy fd-rates --no-verify-jwt`
4. In Database > Extensions, turn on `pg_cron` and `pg_net`, then run the commented `cron.schedule` block at the
   bottom of `supabase/fd_rates.sql` with your project ref and the same secret filled in. Do not commit it that way.
5. Run it once by hand to check, and read the reply (each bank says `updated` or why it kept the old rate):
   `curl -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/fd-rates -H "x-cron-secret: your-value"`

If a bank redesigns its page, its reader fails safe: the saved rate stays, the app shows the date it was last
checked, and after 21 days it is labelled as an old rate. The readers live in `supabase/functions/fd-rates/parse.ts`.

## Mutual fund NAVs, daily refresh

The Mutual funds screen reads a shared `mf_schemes` table (about 14,000 schemes) that a daily job fills from
AMFI's official file, and each person's private watchlist lives in `mf_watchlist`.

1. In the Supabase SQL editor, run `supabase/mf_navs.sql` (two tables, with row-level security).
2. Deploy the function. It uses the same `CRON_SECRET` as the FD rates function, so no new secret is needed:
   `npx supabase functions deploy mf-navs --no-verify-jwt` (run it from the `kept` folder)
3. Run it once by hand and read the reply (`updated`, the scheme count, and how many were skipped):
   `curl.exe -X POST https://YOUR_PROJECT_REF.supabase.co/functions/v1/mf-navs -H "x-cron-secret: your-value"`
   The first run writes about 14 batches and can take up to a minute.
4. Run the commented `cron.schedule` block at the bottom of `supabase/mf_navs.sql` in the SQL editor, with your
   project ref and secret filled in there only. It runs every day at 00:30 India time.

If AMFI's file cannot be read, or has far fewer schemes than usual, nothing is changed. The app keeps showing
the last saved NAVs, each with its own date.

## Help chat (Cloudflare Workers AI)

Nothing to set up by hand. `wrangler.toml` gives the Pages project the AI binding, and `functions/api/help.ts`
is deployed with the site by the workflow (or by `npx wrangler pages deploy` run from the `kept` folder).
Uploading `dist` by hand in the dashboard does not include the function, so typed questions would not work.

Because of `wrangler.toml`, the project's settings now come from that file and can no longer be edited in the
dashboard. If your Supabase project changes, update `SUPABASE_URL` there.

Workers AI's free plan gives 10,000 neurons a day, which is a few hundred typed questions. It stops when they run
out and nothing is charged. There is no per-person limit, so one signed-in person could use up a day's allowance.

After the first deploy with the chat, sign in on the live site, open Ask AI and type a question to check it.

## Database updates for the latest version

Run these in the Supabase SQL editor (each is safe to run again). Nothing breaks if the site goes live first,
but the matching feature will show an error when used until its SQL is run.

1. `supabase/transactions_excluded.sql`: lets an entry be marked "Do not count this" (card bill payments and
   transfers between your own accounts). Until it runs, saving that choice fails with a message saying so.
2. `supabase/mf_navs.sql`: run it again. It adds the optional "units held" column and permission to update it.
   Until it runs, the fund watchlist still works but units cannot be saved.
3. Optional: run `scripts/db/test.sh` (needs a Postgres, see the script) to run the database tests, including the
   new `supabase/tests/database/rates_funds.test.sql`. That test has not been run yet.

4. `supabase/tax_set_aside.sql`: adds the "Tax to set aside" percentage to settings (default 0). Until it runs,
   the Overview works as before and saving a tax percentage shows an error that names this file.
5. `supabase/bills_repeat.sql`: lets a bill repeat every 3, 6 or 12 months. Existing bills stay monthly. Until it
   runs, monthly bills save as before and saving a quarterly or yearly bill fails.
6. `supabase/goals.sql`: creates the savings goals table (private to each person, deleted with the account).
   Until it runs, the Goals card on the Budgets screen says goals could not be loaded.
   Optional: `supabase/tests/database/goals.test.sql` checks it with `scripts/db/test.sh` (not yet run).

## Automatic deploys (GitHub Actions)

Every push to `main` on GitHub builds the app and deploys it to the Cloudflare Pages project `kept`
(the workflow is `.github/workflows/deploy.yml`). It runs the type check and tests first, refuses to deploy if
a secret-looking value is in the build, and refuses to build if the settings below are missing. You can also run
it by hand from the repository's Actions tab.

Add four repository secrets in GitHub: Settings, Secrets and variables, Actions, New repository secret.

| Secret                   | Value                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`      | The Supabase project URL, same as in `.env`                                                                    |
| `VITE_SUPABASE_ANON_KEY` | The Supabase anon (publishable) key, same as in `.env`. Public by design.                                      |
| `CLOUDFLARE_ACCOUNT_ID`  | Cloudflare dashboard, Workers & Pages, the Account ID on the right                                             |
| `CLOUDFLARE_API_TOKEN`   | A token limited to Account, Cloudflare Pages, Edit (My Profile, API Tokens, Create Token, Create Custom Token) |

Never use the Supabase `service_role` key or the Google client secret here. If the token is ever exposed, delete it
in Cloudflare and make a new one.
