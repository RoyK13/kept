// Reads AMFI's daily NAV file (https://www.amfiindia.com/spages/NAVAll.txt). No Deno or browser APIs
// here, so the same code runs in the edge function and in the tests.
//
// Layout: a header row, then groups. A category line such as "Open Ended Schemes(Equity Scheme - Flexi Cap Fund)"
// and a fund house line such as "Axis Mutual Fund" come before the scheme rows, which have 8 fields separated by ";":
//   code;ISIN payout/growth;ISIN reinvestment;name;plan;option;NAV;date

export type Scheme = {
  code: string
  name: string
  fundHouse: string | null
  category: string | null
  plan: string | null
  option: string | null
  nav: number
  navDate: string // ISO date
}

const MONTHS: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  may: '05',
  jun: '06',
  jul: '07',
  aug: '08',
  sep: '09',
  oct: '10',
  nov: '11',
  dec: '12',
}

export function parseAmfiDate(s: string): string | null {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s.trim())
  if (!m) return null
  const mm = MONTHS[m[2].toLowerCase()]
  return mm ? `${m[3]}-${mm}-${m[1].padStart(2, '0')}` : null
}

export function parseAmfi(text: string): { schemes: Scheme[]; skipped: number } {
  const schemes: Scheme[] = []
  let skipped = 0
  let category: string | null = null
  let fundHouse: string | null = null

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (!line.includes(';')) {
      if (/^(open|close|interval)\s*ended/i.test(line)) category = line
      else fundHouse = line
      continue
    }
    if (/^scheme code/i.test(line)) continue
    const f = line.split(';').map((x) => x.trim())
    if (f.length !== 8 || !/^\d+$/.test(f[0])) {
      skipped++
      continue
    }
    const nav = Number.parseFloat(f[6])
    const navDate = parseAmfiDate(f[7])
    // "N.A." and zero NAVs are real in this file. A scheme without a usable NAV is left out, not shown as 0.
    if (!Number.isFinite(nav) || nav <= 0 || nav > 1_000_000 || !navDate || !f[3]) {
      skipped++
      continue
    }
    schemes.push({
      code: f[0],
      name: f[3],
      fundHouse,
      category,
      plan: f[4] || null,
      option: f[5] || null,
      nav,
      navDate,
    })
  }
  return { schemes, skipped }
}
