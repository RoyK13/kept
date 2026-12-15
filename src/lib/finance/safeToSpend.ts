import { daysInMonth, dayOfMonth, daysLeftIncludingToday, monthStart, type ISODate } from './dates'
import type { Paise } from './money'
import { inMonth, sum } from './aggregate'
import type { Bill, Txn } from './types'

export type SafeToSpend = {
  /** What is left this month: carried over + income so far - spent so far. */
  leftPaise: Paise
  /** Active bills whose due day is today or later this month. */
  billsDuePaise: Paise
  setAsidePaise: Paise
  /** The tax share of this month's income so far, held back. */
  taxSetAsidePaise: Paise
  /** Left, minus bills still due, minus the amounts set aside. Can be negative. */
  freePaise: Paise
  daysLeft: number
  /** Free money spread evenly over the days left (including today), in whole rupees. Never negative. */
  perDayPaise: Paise
  overCommitted: boolean
}

/**
 * A bill counts as "still due" when its due day is today or later. A bill whose day has already
 * passed is assumed paid (and, if it was entered as an expense, is already inside "spent").
 * Due days beyond the month's length (e.g. 31 in February) fall on the last day of the month.
 */
/** Whether a bill falls in the given calendar month (1 to 12). Monthly bills fall in every month. */
export function billFallsIn(b: Pick<Bill, 'everyMonths' | 'dueMonth'>, month: number): boolean {
  const every = b.everyMonths ?? 1
  if (every <= 1 || b.dueMonth == null) return true
  return (((month - b.dueMonth) % every) + every) % every === 0
}

export function billsStillDue(bills: Bill[], today: ISODate): Paise {
  const last = daysInMonth(today)
  const d = dayOfMonth(today)
  const month = Number(today.slice(5, 7))
  return bills
    .filter((b) => b.active && billFallsIn(b, month) && Math.min(b.dueDay, last) >= d)
    .reduce((a, b) => a + b.amountPaise, 0)
}

export function safeToSpend(input: {
  today: ISODate
  carriedOverPaise: Paise
  txns: Txn[]
  bills: Bill[]
  setAsidePaise: Paise
  /** Percent of this month's income held back for tax. Leave out for none. */
  taxSetAsidePercent?: number
}): SafeToSpend {
  const month = monthStart(input.today)
  const thisMonth = input.txns.filter((t) => inMonth(t, month) && t.occurredOn <= input.today)
  const income = sum(thisMonth, 'income')
  const spent = sum(thisMonth, 'expense')

  const leftPaise = input.carriedOverPaise + income - spent
  const billsDuePaise = billsStillDue(input.bills, input.today)
  const taxSetAsidePaise =
    Math.round((income * Math.min(Math.max(input.taxSetAsidePercent ?? 0, 0), 100)) / 100 / 100) *
    100
  const freePaise = leftPaise - billsDuePaise - input.setAsidePaise - taxSetAsidePaise
  const daysLeft = daysLeftIncludingToday(input.today)

  return {
    leftPaise,
    billsDuePaise,
    setAsidePaise: input.setAsidePaise,
    taxSetAsidePaise,
    freePaise,
    daysLeft,
    // whole rupees, rounded down: a promise to spend ₹937 a day is easier to keep than ₹937.64
    perDayPaise: freePaise > 0 ? Math.floor(freePaise / daysLeft / 100) * 100 : 0,
    overCommitted: freePaise < 0,
  }
}

/** Opening balance for the next month. */
export function monthRollover(input: {
  carriedOverPaise: Paise
  incomePaise: Paise
  spentPaise: Paise
}): Paise {
  return input.carriedOverPaise + input.incomePaise - input.spentPaise
}
