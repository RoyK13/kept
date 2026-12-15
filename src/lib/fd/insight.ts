import type { Paise } from '@/lib/finance/money'

export type TenorRate = { tenor: string; general: number; senior: number | null }

export type FdRate = {
  bank: string
  label: string
  generalPct: number | null
  seniorPct: number | null
  kind: 'full' | 'headline' | 'link'
  detail: TenorRate[]
  effectiveText: string | null
  note: string | null
  sourceUrl: string
  fetchedAt: string | null
}

/** One year of simple interest, before tax. This is a ceiling, not a forecast: the rates shown are top-of-range. */
export function yearlyInterest(savings: Paise, pct: number): Paise {
  /** Whole rupees, since a ceiling like this should not look precise to the paisa. */
  return Math.round((savings * pct) / 10_000) * 100
}

export function bestGeneral(rows: FdRate[]): FdRate | null {
  let best: FdRate | null = null
  for (const r of rows) {
    if (r.generalPct === null) continue
    if (!best || r.generalPct > (best.generalPct ?? 0)) best = r
  }
  return best
}

export function daysSince(iso: string | null, now: Date): number | null {
  if (!iso) return null
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return null
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000))
}

/** The weekly refresh should land within 7 days. Past 21 the saved rate is probably out of date. */
export const STALE_AFTER_DAYS = 21
