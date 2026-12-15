import type { Paise } from './money'

/** How many months the savings would cover at the usual monthly spend. Null when spend is unknown. */
export function cushionMonths(
  savingsPaise: Paise,
  avgMonthlySpendPaise: Paise | null,
): number | null {
  if (!avgMonthlySpendPaise || avgMonthlySpendPaise <= 0) return null
  return Math.round((savingsPaise / avgMonthlySpendPaise) * 10) / 10
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

export type IncomeRange = { low: Paise; typical: Paise; high: Paise }

/**
 * A likely range for next month's income from the last few months' totals (quartiles and median).
 * Needs at least two months; returns null otherwise.
 */
export function incomeRange(monthlyIncomes: Paise[]): IncomeRange | null {
  const vals = monthlyIncomes.filter((v) => v > 0).sort((a, b) => a - b)
  if (vals.length < 2) return null
  return {
    low: Math.round(quantile(vals, 0.25)),
    typical: Math.round(quantile(vals, 0.5)),
    high: Math.round(quantile(vals, 0.75)),
  }
}
