import { describe, expect, it } from 'vitest'
import { billsPerMonth, runway, scenarioIncome } from './lean'
import { rupeesToPaise as R } from './money'

describe('runway', () => {
  it('divides savings by the monthly shortfall, rounding down', () => {
    expect(runway({ savingsPaise: R(55000), spendPaise: R(30000), incomePaise: 0 })).toEqual({
      kind: 'months',
      months: 1.8,
      shortfallPaise: R(30000),
    })
    expect(
      runway({ savingsPaise: R(100000), spendPaise: R(30000), incomePaise: R(10000) }),
    ).toEqual({ kind: 'months', months: 5, shortfallPaise: R(20000) })
  })
  it('is covered when income meets spending', () => {
    expect(runway({ savingsPaise: 0, spendPaise: R(30000), incomePaise: R(30000) })).toEqual({
      kind: 'covered',
    })
    expect(runway({ savingsPaise: 0, spendPaise: R(30000), incomePaise: R(50000) })).toEqual({
      kind: 'covered',
    })
  })
  it('is zero months with no or negative savings', () => {
    expect(runway({ savingsPaise: 0, spendPaise: R(1000), incomePaise: 0 })).toMatchObject({
      months: 0,
    })
    expect(runway({ savingsPaise: -500, spendPaise: R(1000), incomePaise: 0 })).toMatchObject({
      months: 0,
    })
  })
})

describe('bills per month', () => {
  it('spreads yearly and quarterly bills over the months and skips paused ones', () => {
    const b = (amount: number, everyMonths: number, active = true) => ({
      id: 'x',
      name: 'b',
      amountPaise: R(amount),
      dueDay: 1,
      everyMonths,
      dueMonth: 1,
      active,
    })
    expect(billsPerMonth([b(12000, 1), b(12000, 12), b(900, 3), b(5000, 1, false)])).toBe(R(13300))
    expect(
      billsPerMonth([{ id: 'o', name: 'o', amountPaise: R(500), dueDay: 1, active: true }]),
    ).toBe(R(500))
  })
})

describe('scenario income', () => {
  const h = { low: R(20000), typical: R(40000) }
  it('uses no income, half of typical, or the low end of recent months', () => {
    expect(scenarioIncome('none', h, null)).toBe(0)
    expect(scenarioIncome('half', h, null)).toBe(R(20000))
    expect(scenarioIncome('low', h, null)).toBe(R(20000))
  })
  it('falls back to the typical income from settings, and says so when there is nothing to use', () => {
    expect(scenarioIncome('half', null, R(30000))).toBe(R(15000))
    expect(scenarioIncome('low', null, R(30000))).toBeNull()
    expect(scenarioIncome('half', null, null)).toBeNull()
  })
})
