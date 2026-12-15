import { describe, expect, it } from 'vitest'
import { bestGeneral, daysSince, yearlyInterest, type FdRate } from './insight'

const row = (bank: string, generalPct: number | null): FdRate => ({
  bank,
  label: bank,
  generalPct,
  seniorPct: null,
  kind: 'headline',
  detail: [],
  effectiveText: null,
  note: null,
  sourceUrl: 'x',
  fetchedAt: null,
})

describe('fd insight', () => {
  it('works out a year of interest in whole rupees', () => {
    expect(yearlyInterest(10_000_000, 6.5)).toBe(650_000)
    expect(yearlyInterest(0, 6.5)).toBe(0)
    expect(yearlyInterest(5_500_000, 6.65)).toBe(365_800)
  })
  it('picks the highest general rate and ignores link-only rows', () => {
    expect(bestGeneral([row('a', 6.6), row('b', null), row('c', 7)])?.bank).toBe('c')
    expect(bestGeneral([row('b', null)])).toBeNull()
  })
  it('counts whole days since the last check', () => {
    const now = new Date('2026-12-15T12:00:00Z')
    expect(daysSince('2026-12-08T12:00:00Z', now)).toBe(7)
    expect(daysSince(null, now)).toBeNull()
    expect(daysSince('nonsense', now)).toBeNull()
  })
})
