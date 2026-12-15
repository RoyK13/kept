// Refreshes the FD rates table from each bank's own public rates page. Called weekly by pg_cron.
//
// Runs on Supabase Edge Functions (Deno). SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by
// the platform; the service role key never reaches the browser. CRON_SECRET is a value you choose and
// set with `supabase secrets set`, so only the schedule can trigger a refresh.
//
// A bank whose page cannot be read, or reads as something implausible, keeps its last saved rate and
// date. The app shows that date, so an old rate is never presented as current.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { BANKS, PARSERS, checkParsed } from './parse.ts'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  const secret = Deno.env.get('CRON_SECRET')
  if (!secret || req.headers.get('x-cron-secret') !== secret)
    return new Response('Not allowed', { status: 401 })

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  )
  const result: Record<string, string> = {}

  for (const bank of BANKS) {
    try {
      const res = await fetch(bank.url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KeptRateCheck/1.0)',
          Accept: 'text/html',
        },
        signal: AbortSignal.timeout(20000),
      })
      if (!res.ok) throw new Error(`page returned ${res.status}`)
      const parsed = checkParsed(PARSERS[bank.id](await res.text()))
      if (!parsed) throw new Error('could not read a rate from the page')
      const { error } = await admin.from('fd_rates').upsert({
        bank: bank.id,
        label: bank.label,
        general_pct: parsed.generalPct,
        senior_pct: parsed.seniorPct,
        kind: parsed.kind,
        detail: parsed.detail,
        effective_text: parsed.effectiveText,
        note: parsed.note,
        source_url: bank.url,
        fetched_at: new Date().toISOString(),
      })
      if (error) throw new Error(error.message)
      result[bank.id] = 'updated'
    } catch (e) {
      result[bank.id] = `kept old rate: ${(e as Error).message}`
    }
  }

  return new Response(JSON.stringify(result), { headers: { 'Content-Type': 'application/json' } })
})
