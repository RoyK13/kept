import { addMonths, monthStart, type ISODate } from './dates'
import type { Paise } from './money'
import type { Txn } from './types'

export const counts = (t: Txn) => t.status === undefined || t.status === 'completed'

export function inMonth(t: Txn, month: ISODate): boolean {
  return monthStart(t.occurredOn) === month
}

export function sum(txns: Txn[], kind: Txn['kind']): Paise {
  return txns.filter((t) => t.kind === kind && counts(t)).reduce((a, t) => a + t.amountPaise, 0)
}

/** Expense total per category for one month. Uncategorised spend is keyed by `null`. */
export function spendByCategory(txns: Txn[], month: ISODate): Map<string | null, Paise> {
  const out = new Map<string | null, Paise>()
  for (const t of txns) {
    if (t.kind !== 'expense' || !counts(t) || !inMonth(t, month)) continue
    out.set(t.categoryId, (out.get(t.categoryId) ?? 0) + t.amountPaise)
  }
  return out
}

/** Total spend and income per calendar month (completed transactions only). */
export function totalsByMonth(txns: Txn[]): Map<ISODate, { spent: Paise; income: Paise }> {
  const out = new Map<ISODate, { spent: Paise; income: Paise }>()
  for (const t of txns) {
    if (!counts(t)) continue
    const m = monthStart(t.occurredOn)
    const cur = out.get(m) ?? { spent: 0, income: 0 }
    if (t.kind === 'expense') cur.spent += t.amountPaise
    else cur.income += t.amountPaise
    out.set(m, cur)
  }
  return out
}

/** Average monthly spend over up to `months` full months before the current one that have data. */
export function averageMonthlySpend(txns: Txn[], currentMonth: ISODate, months = 3): Paise | null {
  const totals = totalsByMonth(txns)
  const vals: Paise[] = []
  for (let i = 1; i <= months; i++) {
    const t = totals.get(addMonths(currentMonth, -i))
    if (t && t.spent > 0) vals.push(t.spent)
  }
  if (vals.length === 0) return null
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length)
}
