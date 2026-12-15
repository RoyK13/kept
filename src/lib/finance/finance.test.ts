import { addMonths, daysLeftIncludingToday, daysInMonth, monthStart } from './dates'
import { formatINR, rupeesToPaise } from './money'
import { averageMonthlySpend, spendByCategory } from './aggregate'
import { billsStillDue, monthRollover, safeToSpend } from './safeToSpend'
import { paceProjection, paceStatus, plannedAtDay } from './pace'
import { cushionMonths, incomeRange } from './cushion'
import type { Bill, Txn } from './types'

const R = rupeesToPaise
let n = 0
const tx = (
  kind: Txn['kind'],
  rupees: number,
  occurredOn: string,
  extra: Partial<Txn> = {},
): Txn => ({
  id: String(++n),
  kind,
  amountPaise: R(rupees),
  categoryId: 'food',
  occurredOn,
  ...extra,
})

describe('money', () => {
  it('formats whole rupees, paise and signs', () => {
    expect(formatINR(R(850))).toBe('₹850')
    expect(formatINR(R(1250000))).toBe('₹12,50,000')
    expect(formatINR(R(12.5))).toBe('₹12.50')
    expect(formatINR(R(-3400))).toBe('-₹3,400')
    expect(formatINR(R(18000), { signed: true })).toBe('+₹18,000')
  })
  it('avoids float drift when converting rupees to paise', () => {
    expect(R(0.1 + 0.2)).toBe(30)
    expect(R(19.99)).toBe(1999)
  })
})

describe('dates', () => {
  it('handles month lengths, leap years and days left', () => {
    expect(daysInMonth('2026-02-10')).toBe(28)
    expect(daysInMonth('2028-02-10')).toBe(29)
    expect(daysLeftIncludingToday('2026-12-15')).toBe(17)
    expect(daysLeftIncludingToday('2026-12-31')).toBe(1)
    expect(addMonths('2026-12-01', 1)).toBe('2027-01-01')
    expect(addMonths('2026-01-01', -1)).toBe('2025-12-01')
    expect(monthStart('2026-12-15')).toBe('2026-12-01')
  })
})

describe('safeToSpend', () => {
  const bills: Bill[] = [
    { id: 'b1', name: 'Internet', amountPaise: R(899), dueDay: 20, active: true },
    { id: 'b2', name: 'Phone', amountPaise: R(2501), dueDay: 28, active: true },
    { id: 'b3', name: 'Old gym', amountPaise: R(999), dueDay: 25, active: false },
    { id: 'b4', name: 'Rent', amountPaise: R(12000), dueDay: 1, active: true },
  ]

  it('works out the free amount and the per-day figure', () => {
    const txns = [tx('income', 34400, '2026-12-12'), tx('expense', 22400, '2026-12-10')]
    const r = safeToSpend({
      today: '2026-12-15',
      carriedOverPaise: R(7000),
      txns,
      bills,
      setAsidePaise: R(2000),
    })
    expect(r.leftPaise).toBe(R(19000))
    expect(r.billsDuePaise).toBe(R(3400)) // internet + phone; rent has passed; the inactive one is ignored
    expect(r.freePaise).toBe(R(13600))
    expect(r.daysLeft).toBe(17)
    expect(r.perDayPaise).toBe(R(800))
    expect(r.overCommitted).toBe(false)
  })

  it('never shows a negative per-day amount and flags over-commitment', () => {
    const r = safeToSpend({
      today: '2026-12-15',
      carriedOverPaise: 0,
      txns: [tx('income', 1000, '2026-12-02')],
      bills,
      setAsidePaise: R(500),
    })
    expect(r.freePaise).toBeLessThan(0)
    expect(r.perDayPaise).toBe(0)
    expect(r.overCommitted).toBe(true)
  })

  it('handles zero income and an empty month', () => {
    const r = safeToSpend({
      today: '2026-12-01',
      carriedOverPaise: 0,
      txns: [],
      bills: [],
      setAsidePaise: 0,
    })
    expect(r.leftPaise).toBe(0)
    expect(r.perDayPaise).toBe(0)
    expect(r.daysLeft).toBe(31)
  })

  it('ignores pending, failed and reversed payments, other months, and future dates', () => {
    const txns = [
      tx('expense', 500, '2026-12-05'),
      tx('expense', 700, '2026-12-06', { status: 'pending' }),
      tx('expense', 900, '2026-12-07', { status: 'failed' }),
      tx('expense', 1100, '2026-12-08', { status: 'reversed' }),
      tx('expense', 1300, '2026-11-30'),
      tx('expense', 1500, '2026-12-20'),
    ]
    const r = safeToSpend({
      today: '2026-12-15',
      carriedOverPaise: R(10000),
      txns,
      bills: [],
      setAsidePaise: 0,
    })
    expect(r.leftPaise).toBe(R(9500))
  })

  it('on the last day, one day is left and everything free can be spent today', () => {
    const r = safeToSpend({
      today: '2026-12-31',
      carriedOverPaise: R(3100),
      txns: [],
      bills: [],
      setAsidePaise: 0,
    })
    expect(r.daysLeft).toBe(1)
    expect(r.perDayPaise).toBe(R(3100))
  })

  it('treats a bill due on the 31st as due on the last day of a shorter month', () => {
    const b: Bill[] = [{ id: 'x', name: 'Loan', amountPaise: R(1000), dueDay: 31, active: true }]
    expect(billsStillDue(b, '2026-02-28')).toBe(R(1000))
    expect(billsStillDue(b, '2026-04-30')).toBe(R(1000))
  })

  it('rolls the leftover into next month, including a shortfall', () => {
    expect(
      monthRollover({ carriedOverPaise: R(7000), incomePaise: R(34400), spentPaise: R(30000) }),
    ).toBe(R(11400))
    expect(monthRollover({ carriedOverPaise: 0, incomePaise: R(1000), spentPaise: R(1500) })).toBe(
      R(-500),
    )
  })
})

describe('pace', () => {
  const planned = R(33000)
  const upfront = R(12000)

  it('plans a straight line after the upfront cost', () => {
    expect(plannedAtDay(1, 31, planned, upfront)).toBe(upfront)
    expect(plannedAtDay(31, 31, planned, upfront)).toBe(planned)
    expect(plannedAtDay(16, 31, planned, upfront)).toBe(R(22500))
  })

  it('builds cumulative actual spend and a projection from the daily habit', () => {
    const txns = [
      tx('expense', 12000, '2026-12-01', { categoryId: 'rent' }),
      tx('expense', 300, '2026-12-01'),
      tx('expense', 600, '2026-12-03'),
      tx('expense', 900, '2026-12-05'),
    ]
    const p = paceProjection({
      today: '2026-12-05',
      txns,
      plannedTotalPaise: planned,
      upfrontPaise: upfront,
    })
    expect(p.actual).toEqual([R(12300), R(12300), R(12900), R(12900), R(13800)])
    expect(p.actualToDatePaise).toBe(R(13800))
    // variable = 1800 over 5 days = 360 a day, for the 26 remaining days
    expect(p.projectedEndPaise).toBe(R(13800 + 360 * 26))
    expect(p.overBudgetByPaise).toBe(p.projectedEndPaise - planned)
  })

  it('does not blow up on day 1 or with no spending', () => {
    const p = paceProjection({ today: '2026-12-01', txns: [], plannedTotalPaise: planned })
    expect(p.actual).toEqual([0])
    expect(p.projectedEndPaise).toBe(0)
  })

  it('labels status with thresholds and puts over-commitment first', () => {
    const base = { plannedToDatePaise: R(20000), freePaise: R(1) }
    expect(paceStatus({ ...base, actualToDatePaise: R(20400) }).status).toBe('on_pace')
    expect(paceStatus({ ...base, actualToDatePaise: R(22000) }).status).toBe('slightly_above')
    expect(paceStatus({ ...base, actualToDatePaise: R(25000) }).status).toBe('behind')
    expect(paceStatus({ ...base, actualToDatePaise: R(1000), freePaise: R(-1) }).status).toBe(
      'behind',
    )
    expect(
      paceStatus({ plannedToDatePaise: 0, actualToDatePaise: R(500), freePaise: R(1) }).status,
    ).toBe('on_pace')
  })
})

describe('cushion and income range', () => {
  it('converts savings to months of cover', () => {
    expect(cushionMonths(R(86000), R(36000))).toBe(2.4)
    expect(cushionMonths(R(86000), null)).toBeNull()
    expect(cushionMonths(R(86000), 0)).toBeNull()
  })

  it('needs two months of income before it gives a range', () => {
    expect(incomeRange([R(30000)])).toBeNull()
    expect(incomeRange([])).toBeNull()
  })

  it('gives quartiles and a median, ignoring empty months', () => {
    const r = incomeRange([R(20000), R(0), R(40000), R(30000), R(50000)])!
    expect(r.typical).toBe(R(35000))
    expect(r.low).toBeLessThan(r.typical)
    expect(r.high).toBeGreaterThan(r.typical)
  })
})

describe('aggregates', () => {
  it('sums spend per category for the month, keeping uncategorised spend separate', () => {
    const txns = [
      tx('expense', 100, '2026-12-02', { categoryId: 'food' }),
      tx('expense', 200, '2026-12-03', { categoryId: 'food' }),
      tx('expense', 50, '2026-12-03', { categoryId: null }),
      tx('expense', 999, '2026-11-30', { categoryId: 'food' }),
      tx('income', 5000, '2026-12-04', { categoryId: null }),
    ]
    const m = spendByCategory(txns, '2026-12-01')
    expect(m.get('food')).toBe(R(300))
    expect(m.get(null)).toBe(R(50))
  })

  it('averages the previous full months that have data', () => {
    const txns = [
      tx('expense', 30000, '2026-11-10'),
      tx('expense', 42000, '2026-10-10'),
      tx('expense', 5000, '2026-12-02'),
    ]
    expect(averageMonthlySpend(txns, '2026-12-01')).toBe(R(36000))
    expect(averageMonthlySpend([], '2026-12-01')).toBeNull()
  })
})

describe('tax set aside', () => {
  const income = {
    id: 'i',
    kind: 'income' as const,
    amountPaise: R(50000),
    categoryId: null,
    occurredOn: '2026-12-02',
    status: 'completed' as const,
  }
  it("holds back a share of this month's income", () => {
    const r = safeToSpend({
      today: '2026-12-15',
      carriedOverPaise: 0,
      txns: [income],
      bills: [],
      setAsidePaise: 0,
      taxSetAsidePercent: 20,
    })
    expect(r.taxSetAsidePaise).toBe(R(10000))
    expect(r.freePaise).toBe(R(40000))
  })
  it('does nothing when no percentage is set, and ignores income that is not counted', () => {
    const none = safeToSpend({
      today: '2026-12-15',
      carriedOverPaise: 0,
      txns: [income],
      bills: [],
      setAsidePaise: 0,
    })
    expect(none.taxSetAsidePaise).toBe(0)
    expect(none.freePaise).toBe(R(50000))
    const moved = safeToSpend({
      today: '2026-12-15',
      carriedOverPaise: 0,
      txns: [{ ...income, status: 'excluded' }],
      bills: [],
      setAsidePaise: 0,
      taxSetAsidePercent: 20,
    })
    expect(moved.taxSetAsidePaise).toBe(0)
  })
})

describe('bills that repeat less often than monthly', () => {
  const yearly: Bill = {
    id: 'i',
    name: 'Insurance',
    amountPaise: R(18000),
    dueDay: 20,
    everyMonths: 12,
    dueMonth: 3,
    active: true,
  }
  const quarterly: Bill = {
    id: 'q',
    name: 'Water',
    amountPaise: R(900),
    dueDay: 10,
    everyMonths: 3,
    dueMonth: 2,
    active: true,
  }
  it('count only in the months they fall in', () => {
    expect(billsStillDue([yearly], '2027-03-05')).toBe(R(18000))
    expect(billsStillDue([yearly], '2027-04-05')).toBe(0)
    expect(billsStillDue([yearly], '2027-02-05')).toBe(0)
  })
  it('repeat every few months from the month given, wrapping over the year end', () => {
    const due = (m: string) => billsStillDue([quarterly], `2027-${m}-01`)
    expect([due('02'), due('05'), due('08'), due('11')]).toEqual([R(900), R(900), R(900), R(900)])
    expect([due('01'), due('03'), due('12')]).toEqual([0, 0, 0])
  })
  it('stop counting once the due day has passed, and ignore paused bills', () => {
    expect(billsStillDue([yearly], '2027-03-21')).toBe(0)
    expect(billsStillDue([{ ...yearly, active: false }], '2027-03-05')).toBe(0)
  })
  it('treat a bill with no repeat information as monthly', () => {
    const old: Bill = { id: 'o', name: 'Rent', amountPaise: R(500), dueDay: 28, active: true }
    expect(billsStillDue([old], '2027-07-10')).toBe(R(500))
  })
})
