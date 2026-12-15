import { createDemoStore } from '@/data/demoStore'
import { monthStart, addMonths } from '@/lib/finance/dates'
import { rupeesToPaise as R } from '@/lib/finance/money'
import { buildDashboard, budgetLimit, buildInsights } from './buildDashboard'
import type { Budget, Transaction } from '@/data/types'

const TODAY = '2026-12-15'

async function demo() {
  const store = createDemoStore(TODAY)
  const m = monthStart(TODAY)
  const [settings, categories, txns, month, budgets, prevBudgets, bills] = await Promise.all([
    store.getSettings(),
    store.listCategories(),
    store.listTransactions({ from: addMonths(m, -3), to: TODAY }),
    store.getMonth(m),
    store.listBudgets(m),
    store.listBudgets(addMonths(m, -1)),
    store.listBills(),
  ])
  return { store, settings, categories, txns, month, budgets, prevBudgets, bills }
}

describe('buildDashboard with the demo data', () => {
  it('produces numbers that agree with each other', async () => {
    const d = await demo()
    const dash = buildDashboard({ today: TODAY, ...d })
    expect(dash.plannedTotalPaise).toBe(R(33000))
    expect(dash.safe.leftPaise).toBe(
      d.month.carriedOverPaise +
        d.txns
          .filter((t) => t.kind === 'income' && t.occurredOn.startsWith('2026-12'))
          .reduce((a, t) => a + t.amountPaise, 0) -
        dash.pace.actualToDatePaise,
    )
    expect(dash.safe.freePaise).toBe(
      dash.safe.leftPaise - dash.safe.billsDuePaise - dash.safe.setAsidePaise,
    )
    expect(dash.categories.map((c) => c.name)[0]).toBe('Rent')
    expect(dash.cushionMonths).not.toBeNull()
    expect(dash.recent).toHaveLength(4)
    expect(dash.needsReviewCount).toBe(0)
    expect(dash.incomeRange).not.toBeNull()
  })

  it('counts uncategorised spend and shows it as its own row', async () => {
    const d = await demo()
    await d.store.addTransaction({
      kind: 'expense',
      amountPaise: R(500),
      occurredOn: TODAY,
      payee: 'UPI RAHUL S',
    })
    const txns = await d.store.listTransactions({
      from: addMonths(monthStart(TODAY), -3),
      to: TODAY,
    })
    const dash = buildDashboard({ today: TODAY, ...d, txns })
    expect(dash.needsReviewCount).toBe(1)
    expect(dash.categories.at(-1)?.name).toBe('Uncategorised')
  })

  it('leaves a deleted category out of the planned total', async () => {
    const d = await demo()
    const before = buildDashboard({ today: TODAY, ...d })
    const rent = d.categories.find((c) => c.name === 'Rent')!
    await d.store.updateCategory(rent.id, { archived: true })
    const categories = await d.store.listCategories()
    const after = buildDashboard({ today: TODAY, ...d, categories })
    expect(after.plannedTotalPaise).toBeLessThan(before.plannedTotalPaise)
    const rentLimit = d.budgets.find((b) => b.categoryId === rent.id)!.limitPaise!
    expect(after.plannedTotalPaise).toBe(before.plannedTotalPaise - rentLimit)
  })

  it('has no budget total and says so when none are set', async () => {
    const d = await demo()
    const dash = buildDashboard({ today: TODAY, ...d, budgets: [] })
    expect(dash.hasBudget).toBe(false)
    expect(dash.status).toBe('on_pace')
  })
})

describe('budgets', () => {
  const b = (over: Partial<Budget>): Budget => ({
    id: 'b',
    month: '2026-12-01',
    categoryId: 'c',
    limitPaise: null,
    percent: null,
    rollover: false,
    ...over,
  })

  it('turns a percentage into rupees of the income basis', () => {
    expect(budgetLimit(b({ percent: 25 }), R(40000))).toBe(R(10000))
    expect(budgetLimit(b({ limitPaise: R(3000) }), R(40000))).toBe(R(3000))
  })

  it('adds unspent budget from last month when rollover is on', async () => {
    const d = await demo()
    const food = d.categories.find((c) => c.name === 'Food')!
    const budgets = d.budgets.map((x) => (x.categoryId === food.id ? { ...x, rollover: true } : x))
    const prevBudgets = [b({ month: '2026-11-01', categoryId: food.id, limitPaise: R(8000) })]
    const dash = buildDashboard({ today: TODAY, ...d, budgets, prevBudgets })
    const row = dash.categories.find((c) => c.name === 'Food')!
    // November food spend in the demo data is 640 + 1450 + 640 = 2,730, so 5,270 rolls over.
    expect(row.limitPaise).toBe(R(8000) + R(8000 - 2730))
  })
})

describe('insights', () => {
  it('flags a category well above its usual week, and a budget close to its limit', () => {
    const cat = { id: 'food', name: 'Food', slot: 2, sortOrder: 1, archived: false }
    const mk = (date: string, rupees: number): Transaction => ({
      id: date + rupees,
      kind: 'expense',
      amountPaise: R(rupees),
      categoryId: 'food',
      occurredOn: date,
      payee: null,
      note: null,
      source: 'manual',
      upiRef: null,
      status: 'completed',
      categorySource: null,
      confidence: null,
    })
    const txns = [
      mk('2026-12-14', 1350), // this week
      mk('2026-12-05', 500),
      mk('2026-11-28', 500),
      mk('2026-11-21', 500),
      mk('2026-11-14', 500), // one a week before
    ]
    const out = buildInsights({
      today: TODAY,
      txns,
      categories: [cat],
      rows: [
        {
          categoryId: 'food',
          name: 'Food',
          slot: 2,
          spentPaise: R(7000),
          limitPaise: R(8000),
          pct: 88,
        },
      ],
    })
    expect(out[0]).toBe('Food ran more than double your usual this week.')
    expect(out[1]).toBe('Food is at 88% of its budget, with 17 days left.')
  })

  it('uses a percentage for a moderate rise, and ignores one-off categories and rent-like single payments', () => {
    const cat = { id: 'food', name: 'Food', slot: 2, sortOrder: 1, archived: false }
    const mk = (date: string, rupees: number, categoryId = 'food'): Transaction => ({
      id: date + rupees + categoryId,
      kind: 'expense',
      amountPaise: R(rupees),
      categoryId,
      occurredOn: date,
      payee: null,
      note: null,
      source: 'manual',
      upiRef: null,
      status: 'completed',
      categorySource: null,
      confidence: null,
    })
    const habit = [
      mk('2026-12-14', 800),
      mk('2026-12-05', 500),
      mk('2026-11-28', 500),
      mk('2026-11-21', 500),
      mk('2026-11-14', 500),
    ]
    expect(buildInsights({ today: TODAY, txns: habit, categories: [cat], rows: [] })[0]).toBe(
      'Food ran 60% above your usual this week.',
    )

    // Only one prior week had any spend: "usual" is not meaningful, so nothing is said.
    const sparse = [mk('2026-12-14', 5000), mk('2026-12-05', 500)]
    expect(buildInsights({ today: TODAY, txns: sparse, categories: [cat], rows: [] })).toEqual([])

    // A category that is a single large payment is not flagged as "close to its limit".
    const rent = { id: 'rent', name: 'Rent', slot: 1, sortOrder: 1, archived: false }
    const out = buildInsights({
      today: TODAY,
      txns: [mk('2026-12-01', 12000, 'rent')],
      categories: [rent],
      rows: [
        {
          categoryId: 'rent',
          name: 'Rent',
          slot: 1,
          spentPaise: R(12000),
          limitPaise: R(12000),
          pct: 100,
        },
      ],
    })
    expect(out).toEqual([])
  })

  it('stays quiet when there is nothing to say', () => {
    expect(buildInsights({ today: TODAY, txns: [], categories: [], rows: [] })).toEqual([])
  })
})
