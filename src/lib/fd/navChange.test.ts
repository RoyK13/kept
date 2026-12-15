import { describe, expect, it } from 'vitest'
import { navChange } from './navChange'

describe('navChange', () => {
  it('gives the amount and percentage change', () => {
    const c = navChange(100, 98)!
    expect(c.amount).toBeCloseTo(2)
    expect(c.pct).toBeCloseTo(2.0408, 3)
    expect(navChange(95, 100)!.pct).toBeCloseTo(-5)
  })
  it('gives nothing without a usable earlier NAV', () => {
    expect(navChange(100, null)).toBeNull()
    expect(navChange(100, 0)).toBeNull()
  })
  it('reports no movement as zero', () => {
    expect(navChange(50, 50)).toEqual({ amount: 0, pct: 0 })
  })
})
