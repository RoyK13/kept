import { dayOfMonth, daysInMonth, monthStart, type ISODate } from './dates'
import type { Paise } from './money'
import { counts, inMonth } from './aggregate'
import type { Txn } from './types'

export type PaceInput = {
  today: ISODate
  txns: Txn[]
  /** Total planned spend for the month (usually the sum of the category budgets). */
  plannedTotalPaise: Paise
  /** Spend expected on day 1 (for example rent). The rest of the plan is spread evenly. */
  upfrontPaise?: Paise
}

export type Pace = {
  /** Cumulative actual spend for days 1..today. Index 0 is day 1. */
  actual: Paise[]
  actualToDatePaise: Paise
  plannedToDatePaise: Paise
  /** Where the month will end if the rest of the month looks like the days so far. */
  projectedEndPaise: Paise
  overBudgetByPaise: Paise
}

export function plannedAtDay(
  day: number,
  totalDays: number,
  plannedTotal: Paise,
  upfront: Paise,
): Paise {
  if (totalDays <= 1) return plannedTotal
  const up = Math.min(upfront, plannedTotal)
  return Math.round(up + ((plannedTotal - up) * (day - 1)) / (totalDays - 1))
}

export function paceProjection(input: PaceInput): Pace {
  const month = monthStart(input.today)
  const totalDays = daysInMonth(input.today)
  const dayNow = dayOfMonth(input.today)
  const upfront = input.upfrontPaise ?? 0

  const perDay = new Array<Paise>(dayNow).fill(0)
  for (const t of input.txns) {
    if (t.kind !== 'expense' || !counts(t) || !inMonth(t, month)) continue
    const d = dayOfMonth(t.occurredOn)
    if (d <= dayNow) perDay[d - 1] += t.amountPaise
  }
  const actual: Paise[] = []
  let run = 0
  for (const v of perDay) {
    run += v
    actual.push(run)
  }

  const actualToDatePaise = run
  const plannedToDatePaise = plannedAtDay(dayNow, totalDays, input.plannedTotalPaise, upfront)

  // Day-to-day spend excludes the planned upfront cost, which is a one-off, not a daily habit.
  const variable = Math.max(0, actualToDatePaise - upfront)
  const rate = variable / dayNow
  const remainingDays = totalDays - dayNow
  const projectedEndPaise = Math.round(actualToDatePaise + rate * remainingDays)

  return {
    actual,
    actualToDatePaise,
    plannedToDatePaise,
    projectedEndPaise,
    overBudgetByPaise: projectedEndPaise - input.plannedTotalPaise,
  }
}

export type PaceStatus = 'on_pace' | 'slightly_above' | 'behind'

export const STATUS_LABEL: Record<PaceStatus, string> = {
  on_pace: 'On pace',
  slightly_above: 'A little above pace',
  behind: 'Behind',
}

/**
 * One honest label with a reason. Stays neutral in tone: it describes, it never scolds.
 * Thresholds: up to 3% above the planned pace is "on pace", up to 15% is "a little above".
 */
export function paceStatus(input: {
  actualToDatePaise: Paise
  plannedToDatePaise: Paise
  freePaise: Paise
}): { status: PaceStatus; reason: string } {
  if (input.freePaise < 0) {
    return {
      status: 'behind',
      reason: 'Your bills and savings are more than what is left this month.',
    }
  }
  if (input.plannedToDatePaise <= 0) {
    return { status: 'on_pace', reason: 'No budget set yet, so there is no pace to compare with.' }
  }
  const ratio = input.actualToDatePaise / input.plannedToDatePaise
  if (ratio <= 1.03) return { status: 'on_pace', reason: 'Spending is in line with your plan.' }
  if (ratio <= 1.15) {
    return { status: 'slightly_above', reason: 'Spending is a little ahead of your plan.' }
  }
  return { status: 'behind', reason: 'Spending is well ahead of your plan.' }
}
