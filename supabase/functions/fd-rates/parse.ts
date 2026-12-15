// Reads FD rates out of each bank's own public rates page. No Deno or browser APIs here, so the
// same code runs in the edge function and in the tests.

export type TenorRate = { tenor: string; general: number; senior: number | null }

export type ParsedRate = {
  generalPct: number
  seniorPct: number | null
  kind: 'full' | 'headline'
  detail: TenorRate[]
  effectiveText: string | null
  note: string | null
}

export type BankId = 'sbi' | 'hdfc' | 'icici' | 'kotak'

export const BANKS: { id: BankId; label: string; url: string }[] = [
  {
    id: 'sbi',
    label: 'State Bank of India',
    url: 'https://sbi.co.in/web/interest-rates/deposit-rates/retail-domestic-term-deposits',
  },
  {
    id: 'hdfc',
    label: 'HDFC Bank',
    url: 'https://www.hdfcbank.com/personal/save/deposits/fixed-deposit-interest-rate',
  },
  {
    id: 'icici',
    label: 'ICICI Bank',
    url: 'https://www.icicibank.com/personal-banking/deposits/fixed-deposit/fd-interest-rates',
  },
  {
    id: 'kotak',
    label: 'Kotak Mahindra Bank',
    url: 'https://www.kotak.com/en/personal-banking/deposits/fixed-deposit.html',
  },
]

/** Anything outside this is a mis-read, not a rate. A bad read must never replace a good saved rate. */
export const sane = (n: number | null) => n === null || (Number.isFinite(n) && n >= 2 && n <= 12)

function decode(s: string) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#34;|&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
}

/** Page text with tags turned into " | " separators and everything outside plain ASCII dropped. */
export function toText(html: string) {
  return decode(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, '|'))
    .replace(/[^\x20-\x7e]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(\| ?)+/g, '| ')
}

const num = (s: string) => Number.parseFloat(s)

export function parseSbi(html: string): ParsedRate | null {
  const t = toText(html)
  const start = t.indexOf('Tenors|')
  if (start < 0) return null
  const end = t.indexOf('NON-CALLABLE', start)
  const block = t.slice(start, end > start ? end : start + 1500)
  const rows: TenorRate[] = []
  const re =
    /\|\s*(\d+ (?:days?|years?|Year)[^|]*?(?:to|and up to)[^|]*?)\s*\|\s*(\d{1,2}\.\d{1,2})\s*\|\s*\*?\s*(\d{1,2}\.\d{1,2})/g
  for (const m of block.matchAll(re)) {
    rows.push({ tenor: m[1].replace(/\s+/g, ' ').trim(), general: num(m[2]), senior: num(m[3]) })
  }
  if (rows.length < 4) return null
  const eff = /w\.e\.f\.? (\d{2}\.\d{2}\.\d{4})/i.exec(t)
  return {
    generalPct: Math.max(...rows.map((r) => r.general)),
    seniorPct: Math.max(...rows.map((r) => r.senior ?? 0)),
    kind: 'full',
    detail: rows,
    effectiveText: eff ? `In force from ${eff[1].replace(/\./g, '-')}` : null,
    note: null,
  }
}

export function parseHdfc(html: string): ParsedRate | null {
  const t = toText(html)
  const m = /(\d{1,2}\.\d{2})% Regular Citizens & (\d{1,2}\.\d{2})% Senior Citizens/.exec(t)
  if (!m) return null
  const eff = /FD Interest Rates \(([A-Za-z]+ \d{4})\)/.exec(t)
  return {
    generalPct: num(m[1]),
    seniorPct: num(m[2]),
    kind: 'headline',
    detail: [],
    effectiveText: eff ? `Page dated ${eff[1]}` : null,
    note: 'Highest rate across tenures. The rate for a given tenure can be lower.',
  }
}

export function parseIcici(html: string): ParsedRate | null {
  const m =
    /(\d{1,2}\.\d{2})% for general customers and (\d{1,2}\.\d{2})% for Senior Citizens/i.exec(
      decode(html),
    )
  if (!m) return null
  return {
    generalPct: num(m[1]),
    seniorPct: num(m[2]),
    kind: 'headline',
    detail: [],
    effectiveText: null,
    note: 'Highest rate across tenures. The rate for a given tenure can be lower.',
  }
}

export function parseKotak(html: string): ParsedRate | null {
  const t = toText(html)
  const m = /Earn up to (\d{1,2}\.\d{2})%\*/.exec(t)
  if (!m) return null
  return {
    generalPct: num(m[1]),
    seniorPct: null,
    kind: 'headline',
    detail: [],
    effectiveText: null,
    note: 'The bank marks this "up to" rate with conditions. Check the bank page for the rate that applies.',
  }
}

export const PARSERS: Record<BankId, (html: string) => ParsedRate | null> = {
  sbi: parseSbi,
  hdfc: parseHdfc,
  icici: parseIcici,
  kotak: parseKotak,
}

export function checkParsed(p: ParsedRate | null): ParsedRate | null {
  if (!p) return null
  if (!sane(p.generalPct) || !sane(p.seniorPct)) return null
  if (p.detail.some((r) => !sane(r.general) || !sane(r.senior))) return null
  return p
}
