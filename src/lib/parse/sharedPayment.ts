import type { ISODate } from '@/lib/finance/dates'
import { rupeesToPaise, type Paise } from '@/lib/finance/money'
import { cleanPayee, findDate, findUpiRef, parseAmount } from './statement'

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

/** Reads the text a UPI app shares after a payment, such as "Paid ₹250 to Chai Point on 14 Dec 2026". */
export function parseSharedPayment(input: string): SharedPayment | SharedFailure {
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

  const date = findDate(text)
  return {
    ok: true,
    kind,
    amountPaise: rupeesToPaise(amount),
    payee: cleanPayee(payee),
    occurredOn: date?.date ?? null,
    upiRef: findUpiRef(text),
    uncertain,
  }
}
