import type { Bill } from './types'
import type { Paise } from './money'

export type Runway =
  /** Income covers the spending, so savings are not being used up. */
  | { kind: 'covered' }
  /** Savings last this many months, rounded down to one decimal place. */
  | { kind: 'months'; months: number; shortfallPaise: Paise }

/**
 * How long savings last when `incomePaise` comes in each month and `spendPaise` goes out.
 * Rounded down: a plan that says 1.5 months and lasts 1.6 is better than the other way round.
 */
export function runway(input: {
  savingsPaise: Paise
  spendPaise: Paise
  incomePaise: Paise
}): Runway {
  const shortfallPaise = input.spendPaise - input.incomePaise
  if (shortfallPaise <= 0) return { kind: 'covered' }
  const months = Math.max(
    0,
    Math.floor((Math.max(0, input.savingsPaise) / shortfallPaise) * 10) / 10,
  )
  return { kind: 'months', months, shortfallPaise }
}

/** What the active bills cost in an average month: a yearly bill counts as one twelfth. */
export function billsPerMonth(bills: Bill[]): Paise {
  return Math.round(
    bills.filter((b) => b.active).reduce((a, b) => a + b.amountPaise / (b.everyMonths ?? 1), 0),
  )
}

export type LeanScenario = 'none' | 'half' | 'low'

/** Income to assume in each lean scenario. Null when there is not enough history to say. */
export function scenarioIncome(
  s: LeanScenario,
  history: { low: Paise; typical: Paise } | null,
  typicalFromSettings: Paise | null,
): Paise | null {
  if (s === 'none') return 0
  if (s === 'low') return history ? history.low : null
  const typical = history ? history.typical : typicalFromSettings
  return typical && typical > 0 ? Math.round(typical / 2) : null
}
