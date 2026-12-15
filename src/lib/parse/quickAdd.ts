import { addDays, fromISO, toISO, type ISODate } from '@/lib/finance/dates'
import { rupeesToPaise, type Paise } from '@/lib/finance/money'

export type ParsedEntry = {
  ok: true
  kind: 'expense' | 'income'
  amountPaise: Paise
  occurredOn: ISODate
  /** What is left of the sentence once the amount and date are removed. */
  description: string
  /** A category name or id to preselect, or null when nothing matched. */
  categoryHint: string | null
  categorySource: 'learned' | 'rule' | null
  /** 1 for something the user taught us, 0.8 for a keyword match, 0 for no match. */
  confidence: number
}
export type ParseFailure = { ok: false; reason: string }

/** Keyword to default category name. Extend freely; the user's own corrections always win. */
const KEYWORDS: Record<string, string[]> = {
  Food: [
    'lunch', 'dinner', 'breakfast', 'brunch', 'snack', 'snacks', 'coffee', 'tea', 'chai', 'swiggy',
    'zomato', 'groceries', 'grocery', 'restaurant', 'cafe', 'biryani', 'pizza', 'food', 'dining',
  ],
  Transport: [
    'uber', 'ola', 'rapido', 'auto', 'cab', 'taxi', 'metro', 'bus', 'train', 'fuel', 'petrol',
    'diesel', 'parking', 'toll', 'flight',
  ],
  Bills: [
    'electricity', 'internet', 'wifi', 'broadband', 'phone', 'recharge', 'water', 'gas', 'bill',
    'insurance', 'emi',
  ],
  Rent: ['rent'],
  Shopping: ['amazon', 'flipkart', 'myntra', 'clothes', 'shirt', 'shoes', 'shopping', 'gift'],
  Fun: ['movie', 'netflix', 'spotify', 'game', 'party', 'drinks', 'bar', 'concert', 'outing'],
  Health: ['doctor', 'medicine', 'pharmacy', 'gym', 'hospital', 'dentist', 'clinic', 'checkup'],
}

const INCOME_WORDS = ['salary', 'received', 'income', 'credited', 'payment from', 'got paid', 'invoice', 'refund']

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MON_RE = MONTHS.join('|')
const WD_RE = WEEKDAYS.join('|')

/** Lowercase, trimmed key used to remember a payee or description. */
export function merchantKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

function resolveDay(today: ISODate, day: number, monthIdx: number, year?: number): ISODate | null {
  const t = fromISO(today)
  const y = year ?? t.getFullYear()
  const d = new Date(y, monthIdx, day)
  if (d.getMonth() !== monthIdx || d.getDate() !== day) return null // e.g. 31 feb
  let iso = toISO(d)
  if (year === undefined && iso > today) iso = toISO(new Date(y - 1, monthIdx, day))
  return iso
}

type DateHit = { date: ISODate; rest: string }

function extractDate(input: string, today: ISODate): DateHit {
  let s = input
  const take = (re: RegExp) => {
    const m = re.exec(s)
    if (!m) return null
    s = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).trim()
    return m
  }

  if (take(/\bday before yesterday\b/)) return { date: addDays(today, -2), rest: s }
  if (take(/\b(?:yesterday|yday)\b/)) return { date: addDays(today, -1), rest: s }
  if (take(/\btoday\b/)) return { date: today, rest: s }

  let m = take(new RegExp(`\\b(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MON_RE})[a-z]*\\b`))
  if (m) {
    const d = resolveDay(today, Number(m[1]), MONTHS.indexOf(m[2]))
    if (d) return { date: d, rest: s }
  }
  m = take(new RegExp(`\\b(?:on\\s+)?(${MON_RE})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`))
  if (m) {
    const d = resolveDay(today, Number(m[2]), MONTHS.indexOf(m[1]))
    if (d) return { date: d, rest: s }
  }
  m = take(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/) // dd/mm[/yyyy], the Indian order
  if (m) {
    const yr = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : undefined
    const d = resolveDay(today, Number(m[1]), Number(m[2]) - 1, yr)
    if (d) return { date: d, rest: s }
  }
  m = take(new RegExp(`\\b(last\\s+|on\\s+)?(${WD_RE})[a-z]*\\b`))
  if (m) {
    const target = WEEKDAYS.indexOf(m[2])
    const todayIdx = fromISO(today).getDay()
    let back = (todayIdx - target + 7) % 7
    if (back === 0 && m[1]?.trim() === 'last') back = 7
    return { date: addDays(today, -back), rest: s }
  }
  return { date: today, rest: s }
}

type AmountHit = { rupees: number; rest: string }

function extractAmount(input: string): AmountHit | null {
  const re = /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)(k)?\b|(\d[\d,]*(?:\.\d+)?)(k)?\b/gi
  const hits: { rupees: number; start: number; end: number; hasCurrency: boolean }[] = []
  for (const m of input.matchAll(re)) {
    const raw = (m[1] ?? m[3]).replace(/,/g, '')
    let v = Number(raw)
    if (m[2] || m[4]) v *= 1000
    if (!Number.isFinite(v) || v <= 0 || v > 1e9) continue
    hits.push({ rupees: v, start: m.index!, end: m.index! + m[0].length, hasCurrency: m[1] !== undefined })
  }
  if (hits.length === 0) return null
  // A currency-marked number wins; otherwise take the largest ("2 coffees 80" means 80).
  const pick =
    hits.find((h) => h.hasCurrency) ?? hits.reduce((a, b) => (b.rupees > a.rupees ? b : a))
  const rest = (input.slice(0, pick.start) + ' ' + input.slice(pick.end)).replace(/\s+/g, ' ').trim()
  return { rupees: pick.rupees, rest }
}

export function guessCategory(
  description: string,
  learned: Record<string, string>,
): Pick<ParsedEntry, 'categoryHint' | 'categorySource' | 'confidence'> {
  const key = merchantKey(description)
  if (key && learned[key]) return { categoryHint: learned[key], categorySource: 'learned', confidence: 1 }
  const words = new Set(key.split(' '))
  for (const [category, list] of Object.entries(KEYWORDS)) {
    if (list.some((w) => words.has(w))) return { categoryHint: category, categorySource: 'rule', confidence: 0.8 }
  }
  return { categoryHint: null, categorySource: null, confidence: 0 }
}

/**
 * Turns a sentence such as "lunch 280 yesterday" into a draft entry. It never saves anything: the
 * caller shows the result ("Read as: lunch, yesterday") so the person can confirm or fix it.
 */
export function parseQuickAdd(
  input: string,
  today: ISODate,
  learned: Record<string, string> = {},
): ParsedEntry | ParseFailure {
  const text = input.trim()
  if (!text) return { ok: false, reason: 'Type an amount, like "lunch 280".' }

  const lower = text.toLowerCase()
  const { date, rest: afterDate } = extractDate(lower, today)
  const amount = extractAmount(afterDate)
  if (!amount) return { ok: false, reason: 'I could not find an amount.' }

  let kind: ParsedEntry['kind'] = 'expense'
  let description = amount.rest
  if (/^\+/.test(description) || INCOME_WORDS.some((w) => lower.includes(w))) kind = 'income'
  description = description.replace(/^\+\s*/, '').replace(/\b(?:on|at|for|paid|spent|of)\b/g, ' ').replace(/\s+/g, ' ').trim()

  return {
    ok: true,
    kind,
    amountPaise: rupeesToPaise(amount.rupees),
    occurredOn: date,
    description,
    ...(kind === 'expense'
      ? guessCategory(description, learned)
      : { categoryHint: null, categorySource: null, confidence: 0 }),
  }
}
