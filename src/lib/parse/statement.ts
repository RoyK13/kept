import { toISO, type ISODate } from '@/lib/finance/dates'
import { rupeesToPaise, type Paise } from '@/lib/finance/money'

/** One line of a bank or UPI statement, read but not yet saved. */
export type StatementEntry = {
  kind: 'expense' | 'income'
  amountPaise: Paise
  occurredOn: ISODate
  /** The merchant or person, tidied up from the bank's narration. */
  payee: string
  /** The raw narration, kept so the person can check it. */
  raw: string
  upiRef: string | null
  /** True when the file did not make clear whether money went out or came in. */
  uncertain: boolean
}

export type StatementResult =
  { ok: true; entries: StatementEntry[]; skipped: number } | { ok: false; reason: string }

// A time after the month ("21 Dec, 10:30" or "21 Dec 10 pm") is not a two-digit year.
const NOT_A_TIME = String.raw`(?![:.]\d|\s?[ap]\.?m\b)`

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

export function makeDate(y: number, m: number, d: number): ISODate | null {
  const full = y < 100 ? 2000 + y : y
  const dt = new Date(full, m - 1, d)
  if (dt.getFullYear() !== full || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null
  if (full < 2000 || full > 2100) return null
  return toISO(dt)
}

/** Finds the first date in a piece of text. Indian order (day first) is assumed for numeric dates. */
export function findDate(text: string): { date: ISODate; index: number; length: number } | null {
  const patterns: Array<[RegExp, (m: RegExpExecArray) => ISODate | null]> = [
    [/\b(\d{4})-(\d{2})-(\d{2})\b/, (m) => makeDate(+m[1], +m[2], +m[3])],
    [/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})\b/, (m) => makeDate(+m[3], +m[2], +m[1])],
    [
      new RegExp(
        String.raw`\b(\d{1,2})(?:st|nd|rd|th)?[ ,-]+([A-Za-z]{3,9})[ ,-]+(\d{4}|\d{2})\b` +
          NOT_A_TIME,
        'i',
      ),
      (m) => {
        const mi = MONTHS.indexOf(m[2].slice(0, 3).toLowerCase())
        return mi < 0 ? null : makeDate(+m[3], mi + 1, +m[1])
      },
    ],
    [
      /\b([A-Za-z]{3,9})[ \-]+(\d{1,2})(?:st|nd|rd|th)?,?[ \-]+(\d{4})\b/,
      (m) => {
        const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase())
        return mi < 0 ? null : makeDate(+m[3], mi + 1, +m[2])
      },
    ],
  ]
  let best: { date: ISODate; index: number; length: number } | null = null
  for (const [re, build] of patterns) {
    const m = re.exec(text)
    if (!m) continue
    const date = build(m)
    if (date && (!best || m.index < best.index))
      best = { date, index: m.index, length: m[0].length }
  }
  return best
}

/** "1,234.50", "Rs. 120", "(45.00)" and "120.00 Dr" to a number; negative for brackets or a minus. */
export function parseAmount(cell: string): number | null {
  const s = cell.replace(/[₹]|rs\.?|inr/gi, '').trim()
  if (!s) return null
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s)
  const m = /(\d[\d,]*(?:\.\d+)?)/.exec(s)
  if (!m) return null
  const n = Number(m[1].replace(/,/g, ''))
  if (!Number.isFinite(n)) return null
  return neg ? -n : n
}

/** Splits CSV text into rows, handling quotes and a comma, semicolon or tab delimiter. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, '')
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const counts: Array<[string, number]> = [',', ';', '\t', '|'].map((d) => [
    d,
    firstLine.split(d).length,
  ])
  const delim = counts.reduce((a, b) => (b[1] > a[1] ? b : a))[0]
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === delim) {
      row.push(cell.trim())
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++
      row.push(cell.trim())
      cell = ''
      if (row.some((c) => c)) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell.trim())
  if (row.some((c) => c)) rows.push(row)
  return rows
}

const NOISE = new Set([
  'upi',
  'dr',
  'cr',
  'p2m',
  'p2a',
  'p2p',
  'imps',
  'neft',
  'rtgs',
  'nach',
  'pos',
  'ecom',
  'na',
  'ach',
])

/** "UPI/P2M/123456789012/SWIGGY LIMITED/..." to "Swiggy Limited". */
export function cleanPayee(narration: string): string {
  let text = narration.replace(/\s+/g, ' ').trim()
  text = text.replace(
    /^(paid to|received from|payment to|payment from|sent to|money sent to|transfer to|transfer from)\s+/i,
    '',
  )
  const parts = text
    .split(/[/\-|]/)
    .map((p) => p.split(' ').filter((w) => !NOISE.has(w.toLowerCase())).join(' ').trim())
  const useful = parts.filter((p) => {
    const lower = p.toLowerCase()
    if (!/[a-z]{3}/i.test(p)) return false
    if (p.includes('@')) return false
    if (NOISE.has(lower)) return false
    if (/^(debit|credit|upi|ref|utr|txn)\b/i.test(p)) return false
    return true
  })
  const chosen = (useful[0] ?? text).replace(/\b(ref|utr|txn)\s*(no|id)?\.?:?\s*\w+/gi, '').trim()
  const nice = chosen.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase())
  return nice.slice(0, 60)
}

export function findUpiRef(text: string): string | null {
  return /(?<!\d)(\d{12})(?!\d)/.exec(text)?.[1] ?? null
}

type Cols = {
  date: number
  desc: number
  debit: number
  credit: number
  amount: number
  drcr: number
  status: number
  ref: number
}

function mapHeader(cells: string[]): Cols | null {
  const lower = cells.map((c) => c.toLowerCase().replace(/[._*]/g, ' ').replace(/\s+/g, ' ').trim())
  const find = (re: RegExp, not?: RegExp) =>
    lower.findIndex((c) => re.test(c) && !(not && not.test(c)))
  let date = find(/date/, /value|post/)
  if (date < 0) date = find(/date/)
  const cols: Cols = {
    date,
    desc: find(
      /narration|description|particulars|details|remarks|merchant|payee|transaction$|paid to|name/,
    ),
    debit: find(/debit|withdraw|paid out|money out|dr amount|^dr$/),
    credit: find(/credit|deposit|paid in|money in|cr amount|^cr$/),
    amount: find(/^(transaction |txn )?amount( \(inr\)| in inr| inr)?$/),
    drcr: find(/^(dr ?\/ ?cr|cr ?\/ ?dr|type|transaction type|debit ?\/ ?credit)$/),
    status: find(/status/),
    ref: find(/ref|utr|chq|cheque|transaction id|txn id/),
  }
  if (cols.date < 0) return null
  if (cols.debit < 0 && cols.credit < 0 && cols.amount < 0) return null
  return cols
}

/** Reads a CSV export from a bank or a UPI app. */
export function parseStatementCsv(text: string): StatementResult {
  const rows = parseCsv(text)
  let headerAt = -1
  let cols: Cols | null = null
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const c = mapHeader(rows[i])
    if (c) {
      headerAt = i
      cols = c
      break
    }
  }
  if (!cols) {
    return {
      ok: false,
      reason:
        'Could not find the date and amount columns. Check that the file is a statement export with a header row.',
    }
  }
  const entries: StatementEntry[] = []
  let skipped = 0
  for (const row of rows.slice(headerAt + 1)) {
    const found = findDate(row[cols.date] ?? '')
    if (!found) {
      if (row.some((c) => c)) skipped++
      continue
    }
    const status = cols.status >= 0 ? (row[cols.status] ?? '').toLowerCase() : ''
    if (/fail|declin|revers|pending|cancel/.test(status)) {
      skipped++
      continue
    }
    const raw =
      cols.desc >= 0 ? (row[cols.desc] ?? '') : row.filter((_, i) => i !== cols.date).join(' ')
    let kind: 'expense' | 'income' | null = null
    let amount: number | null = null
    let uncertain = false
    const debit = cols.debit >= 0 ? parseAmount(row[cols.debit] ?? '') : null
    const credit = cols.credit >= 0 ? parseAmount(row[cols.credit] ?? '') : null
    if (debit && Math.abs(debit) > 0) {
      kind = 'expense'
      amount = Math.abs(debit)
    } else if (credit && Math.abs(credit) > 0) {
      kind = 'income'
      amount = Math.abs(credit)
    } else if (cols.amount >= 0) {
      const a = parseAmount(row[cols.amount] ?? '')
      if (a !== null && a !== 0) {
        amount = Math.abs(a)
        const flag =
          cols.drcr >= 0
            ? (row[cols.drcr] ?? '').toLowerCase()
            : (row[cols.amount] ?? '').toLowerCase()
        if (/\b(cr|credit|received|deposit)\b/.test(flag)) kind = 'income'
        else if (/\b(dr|debit|paid|sent|withdrawal)\b/.test(flag)) kind = 'expense'
        else if (a < 0) kind = 'expense'
        else {
          kind = 'expense'
          uncertain = true
        }
      }
    }
    if (!kind || !amount) {
      skipped++
      continue
    }
    const refCell = cols.ref >= 0 ? (row[cols.ref] ?? '') : ''
    entries.push({
      kind,
      amountPaise: rupeesToPaise(amount),
      occurredOn: found.date,
      payee: cleanPayee(raw) || 'Statement entry',
      raw,
      upiRef: findUpiRef(raw) ?? findUpiRef(refCell),
      uncertain,
    })
  }
  if (entries.length === 0) return { ok: false, reason: 'No transactions were found in this file.' }
  return { ok: true, entries, skipped }
}

const MONEY = /(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*\.\d{2}(?!\d)/gi
const OUT_WORDS = /\b(debit|debited|dr|paid|payment to|sent|purchase|withdrawal|spent)\b/i
const IN_WORDS = /\b(credit|credited|cr|received|refund|deposit)\b/i

/** Reads the text of a PDF statement, one line per row. Bank layouts differ, so every row is checked in the preview. */
export function parseStatementText(text: string): StatementResult {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const blocks: string[] = []
  for (const line of lines) {
    const d = findDate(line)
    if (d && d.index < 12) blocks.push(line)
    else if (blocks.length && !/^(page|opening|closing|statement|total)\b/i.test(line)) {
      blocks[blocks.length - 1] += ' ' + line
    }
  }
  const entries: StatementEntry[] = []
  let skipped = 0
  let prevBalance: number | null = null
  for (const block of blocks) {
    const d = findDate(block)
    if (!d) continue
    const body = (block.slice(0, d.index) + ' ' + block.slice(d.index + d.length)).trim()
    const money = [...body.matchAll(MONEY)]
    const nums = money.map((m) => parseAmount(m[0])).filter((n): n is number => n !== null)
    if (nums.length === 0) {
      skipped++
      continue
    }
    const amount = nums[0]
    const balance = nums.length >= 2 ? nums[nums.length - 1] : null
    const narration = body.replace(MONEY, ' ').replace(/\s+/g, ' ').trim()
    let kind: 'expense' | 'income' | null = null
    let uncertain = false
    if (
      balance !== null &&
      prevBalance !== null &&
      Math.abs(Math.abs(balance - prevBalance) - amount) < 0.011
    ) {
      kind = balance > prevBalance ? 'income' : 'expense'
    } else if (IN_WORDS.test(narration) && !OUT_WORDS.test(narration)) kind = 'income'
    else if (OUT_WORDS.test(narration) && !IN_WORDS.test(narration)) kind = 'expense'
    else {
      kind = 'expense'
      uncertain = true
    }
    if (balance !== null) prevBalance = balance
    if (amount <= 0) {
      skipped++
      continue
    }
    entries.push({
      kind,
      amountPaise: rupeesToPaise(amount),
      occurredOn: d.date,
      payee: cleanPayee(narration) || 'Statement entry',
      raw: narration,
      upiRef: findUpiRef(narration),
      uncertain,
    })
  }
  if (entries.length === 0) {
    return {
      ok: false,
      reason:
        'No transactions were found. If this is a scanned PDF, try the CSV or Excel export from your bank or app instead.',
    }
  }
  return { ok: true, entries, skipped }
}

/** True when an existing entry looks like the same transaction as a statement row. */
export function isDuplicate(
  entry: Pick<StatementEntry, 'kind' | 'amountPaise' | 'occurredOn' | 'upiRef'>,
  existing: Array<{ kind: string; amountPaise: number; occurredOn: string; upiRef: string | null }>,
): boolean {
  return existing.some((t) =>
    entry.upiRef && t.upiRef
      ? t.upiRef === entry.upiRef
      : t.kind === entry.kind &&
        t.amountPaise === entry.amountPaise &&
        t.occurredOn === entry.occurredOn,
  )
}
