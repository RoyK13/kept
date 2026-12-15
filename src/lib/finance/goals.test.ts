import { describe, expect, it } from 'vitest'
import { goalPercent, goalState, monthlyNeed, monthsToGoal } from './goals'
import { rupeesToPaise as R } from './money'

const g = (target: number, saved: number, targetDate: string | null) => ({
  targetPaise: R(target),
  savedPaise: R(saved),
  targetDate,
})

describe('months to a goal', () => {
  it('counts this month and the target month', () => {
    expect(monthsToGoal('2026-12-16', '2026-12-31')).toBe(1)
    expect(monthsToGoal('2026-12-16', '2027-03-01')).toBe(4)
    expect(monthsToGoal('2026-01-31', '2027-01-01')).toBe(13)
  })
})

describe('goal state', () => {
  it('divides what is left over the months, rounding up to a whole rupee', () => {
    const s = goalState(g(100000, 10000, '2027-03-20'), '2026-12-16')
    expect(s).toEqual({ kind: 'dated', leftPaise: R(90000), months: 4, perMonthPaise: R(22500) })
    const odd = goalState(g(1000, 0, '2027-02-10'), '2026-12-16')
    expect(odd.kind === 'dated' && odd.perMonthPaise).toBe(R(334))
  })
  it('is reached when saved covers the target, even with a date', () => {
    expect(goalState(g(5000, 5000, '2027-01-01'), '2026-12-16')).toEqual({ kind: 'reached' })
    expect(goalState(g(5000, 9000, null), '2026-12-16')).toEqual({ kind: 'reached' })
  })
  it('is open without a date and late once the date has passed', () => {
    expect(goalState(g(5000, 1000, null), '2026-12-16')).toEqual({
      kind: 'open',
      leftPaise: R(4000),
    })
    expect(goalState(g(5000, 1000, '2026-12-15'), '2026-12-16')).toEqual({
      kind: 'late',
      leftPaise: R(4000),
    })
  })
  it('treats a date today as still possible', () => {
    expect(goalState(g(5000, 1000, '2026-12-16'), '2026-12-16').kind).toBe('dated')
  })
})

describe('monthly need and percent', () => {
  it('adds up only goals that have a date still ahead', () => {
    const list = [
      g(12000, 0, '2027-11-30'),
      g(5000, 1000, null),
      g(3000, 0, '2026-01-01'),
      g(1000, 1000, '2027-01-01'),
    ]
    expect(monthlyNeed(list, '2026-12-16')).toBe(R(1000))
  })
  it('never goes outside 0 to 100', () => {
    expect(goalPercent({ targetPaise: R(200), savedPaise: R(50) })).toBe(25)
    expect(goalPercent({ targetPaise: R(200), savedPaise: R(900) })).toBe(100)
    expect(goalPercent({ targetPaise: R(200), savedPaise: 0 })).toBe(0)
  })
})
