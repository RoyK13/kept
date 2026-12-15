// Saves AMFI's official daily NAVs into the mf_schemes table. Called once a day by pg_cron.
//
// Runs on Supabase Edge Functions (Deno). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the
// platform; the service role key never reaches the browser. CRON_SECRET is the same value the fd-rates
// function uses, set with `supabase secrets set`, so only the schedule can trigger a refresh.
//
// If the file cannot be read or looks wrong, nothing is changed and the app keeps showing the last saved
// NAVs with their own dates.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { parseAmfi } from './parse.ts'

const SOURCE = 'https://www.amfiindia.com/spages/NAVAll.txt'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret)
    return new Response('Not allowed', { status: 401 })

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  let text: string
  try {
    const res = await fetch(SOURCE, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; KeptNavCheck/1.0)' },
      signal: AbortSignal.timeout(60000),
    })
    if (!res.ok) return json({ result: `kept old NAVs: AMFI returned ${res.status}` }, 502)
    text = await res.text()
  } catch (e) {
    return json({ result: `kept old NAVs: ${(e as Error).message}` }, 502)
  }

  const { schemes, skipped } = parseAmfi(text)
  // The real file has about 14,000 schemes. Far fewer means the layout changed, so change nothing.
  if (schemes.length < 5000)
    return json({ result: `kept old NAVs: only read ${schemes.length} schemes`, skipped }, 502)

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const now = new Date().toISOString()
  for (let i = 0; i < schemes.length; i += 1000) {
    const rows = schemes.slice(i, i + 1000).map((s) => ({
      code: s.code,
      name: s.name,
      fund_house: s.fundHouse,
      category: s.category,
      plan: s.plan,
      option: s.option,
      nav: s.nav,
      nav_date: s.navDate,
      updated_at: now,
    }))
    const { error } = await admin.from('mf_schemes').upsert(rows)
    if (error) return json({ result: `stopped after ${i} schemes: ${error.message}` }, 500)
  }
  return json({ result: 'updated', schemes: schemes.length, skipped })
})
