import { toISO, type ISODate } from '@/lib/finance/dates'
import { rupeesToPaise, type Paise } from '@/lib/finance/money'
import { cleanPayee, findDate, findUpiRef, makeDate, parseAmount } from './statement'

export type SharedPayment = {
  ok: true
  kind: 'expense' | 'income'
  amountPaise: Paise
  payee: string
  /** The date in the message, or null when it did not have one. */
  occurredOn: ISODate | null
  upiRef: string | null
  /** True when the message did not say clearly whether money went out or came in. */
  uncertain: boolean
}
export type SharedFailure = { ok: false; reason: string }

const OUT = /\b(paid|sent|debited|payment (?:of|to|successful)|transferred to|spent)\b/i
const IN = /\b(received|credited|refund(?:ed)?|got|deposited)\b/i
const AMOUNT = /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)/i

const MONTH =
  '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?'
const DAY = '(\\d{1,2})(?:st|nd|rd|th)?'
const DAY_MONTH = new RegExp(`\\b${DAY}[ -]${MONTH}\\b`, 'i')
const MONTH_DAY = new RegExp(`\\b${MONTH} ${DAY}\\b`, 'i')
const MONTH_KEYS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')

/** "21 Dec" with no year: the most recent such day, since a payment cannot be in the future. */
function findDayMonth(text: string, today: Date): ISODate | null {
  const dayFirst = DAY_MONTH.exec(text)
  const monthFirst = dayFirst ? null : MONTH_DAY.exec(text)
  if (!dayFirst && !monthFirst) return null
  const day = Number(dayFirst ? dayFirst[1] : monthFirst![2])
  const name = dayFirst ? dayFirst[2] : monthFirst![1]
  const month = MONTH_KEYS.indexOf(name.toLowerCase()) + 1
  for (const year of [today.getFullYear(), today.getFullYear() - 1]) {
    const date = makeDate(year, month, day)
    if (date && date <= toISO(today)) return date
  }
  return null
}

/** Reads the text a UPI app shares after a payment, such as "Paid ₹250 to Chai Point on 14 Dec 2026". */
export function parseSharedPayment(
  input: string,
  today: Date = new Date(),
): SharedPayment | SharedFailure {
  const text = input.replace(/\s+/g, ' ').trim()
  if (!text) return { ok: false, reason: 'Nothing to read yet.' }
  const m = AMOUNT.exec(text)
  const amount = m ? parseAmount(m[1]) : null
  if (!amount || amount <= 0) {
    return { ok: false, reason: 'Could not find an amount. It should look like ₹250.' }
  }
  const isOut = OUT.test(text)
  const isIn = IN.test(text)
  const kind: 'expense' | 'income' = isIn && !isOut ? 'income' : 'expense'
  const uncertain = isIn === isOut

  let payee = ''
  const named =
    /(?:paid to|sent to|payment to|transferred to|received from|credited by|paid by|money from)\s+(.+?)(?=\s+(?:on|at|via|using|through|upi|ref|utr|txn|transaction|dated|for|a\/c|account|bank|id|order|number|successful|completed|status)\b|\s+\d{6,}|\s+(?:₹|rs\.?|inr)\s*\d|[.,(]|$)/i.exec(
      text,
    )
  if (named) payee = named[1]
  else {
    const loose =
      /\b(?:to|from)\s+([A-Za-z][A-Za-z0-9 &'.@-]{1,40}?)(?=\s+(?:on|at|via|using|upi|ref|utr|txn|transaction|dated|for|id|order|successful|completed)\b|\s+\d{6,}|[.,(]|$)/i.exec(
        text,
      )
    if (loose) payee = loose[1]
  }

  // The amount is taken out first, so that "₹5 May Stores" is not read as 5 May.
  const date = findDate(text)?.date ?? findDayMonth(text.replace(AMOUNT, ' '), today)
  return {
    ok: true,
    kind,
    amountPaise: rupeesToPaise(amount),
    payee: cleanPayee(payee),
    occurredOn: date,
    upiRef: findUpiRef(text),
    uncertain,
  }
}
