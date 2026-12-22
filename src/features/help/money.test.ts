import { buildDashboard } from '@/features/overview/buildDashboard'
import type { BillRow, MonthRow, Settings, Transaction } from '@/data/types'
import { moneyAnswer, percentIn, type MoneyFacts } from './money'

const today = '2026-12-01'

const base: Settings = {
  currency: 'INR',
  incomePattern: 'irregular',
  typicalIncomePaise: null,
  cushionTargetMonths: 3,
  savingsPaise: 0,
  savingsUpdatedOn: null,
  setAsideMonthlyPaise: 0,
  taxSetAsidePercent: 0,
  budgetMode: 'fixed',
  onboarded: true,
}

let n = 0
function txn(kind: 'income' | 'expense', rupees: number, occurredOn = today): Transaction {
  return {
    id: String(++n),
    kind,
    amountPaise: rupees * 100,
    categoryId: null,
    occurredOn,
    payee: null,
    note: null,
    source: 'manual',
    upiRef: null,
    status: 'completed',
    categorySource: null,
    confidence: null,
  }
}

function bill(rupees: number, dueDay = 5, over: Partial<BillRow> = {}): BillRow {
  return {
    id: String(++n),
    name: 'Rent',
    amountPaise: rupees * 100,
    dueDay,
    everyMonths: 1,
    dueMonth: null,
    categoryId: null,
    active: true,
    ...over,
  }
}

function facts(over: {
  txns?: Transaction[]
  bills?: BillRow[]
  settings?: Partial<Settings>
  month?: Partial<MonthRow>
  on?: string
}): MoneyFacts {
  const settings = { ...base, ...over.settings }
  const month = {
    month: '2026-12-01',
    carriedOverPaise: 0,
    expectedIncomePaise: null,
    ...over.month,
  }
  const txns = over.txns ?? []
  const bills = over.bills ?? []
  const on = over.on ?? today
  const dashboard = buildDashboard({
    today: on,
    settings,
    categories: [],
    txns,
    month,
    budgets: [],
    prevBudgets: [],
    bills,
  })
  return { today: on, settings, month, txns, bills, dashboard }
}

const row = (a: ReturnType<typeof moneyAnswer>, label: string) =>
  a.rows?.find((r) => r.label === label)?.value
const text = (a: ReturnType<typeof moneyAnswer>) => [...a.lines, ...(a.after ?? [])].join(' ')

test('plan: saves 20%, keeps bills, and gives the rest to spend', () => {
  const a = moneyAnswer(
    'money-plan',
    facts({ txns: [txn('income', 40000)], bills: [bill(12000)] }),
    20,
  )
  expect(row(a, 'Suggested savings')).toBe('₹8,000')
  expect(row(a, 'Suggested spending')).toBe('₹20,000')
  expect(text(a)).toContain('₹645 a day across the month')
  expect(text(a)).toContain('₹20,000 is left for the next 31 days')
  expect(text(a)).toContain('change Set aside each month in Settings to ₹8,000')
  expect(a.choosePercent).toBe(true)
})

test('plan: follows the chosen share', () => {
  const a = moneyAnswer('money-plan', facts({ txns: [txn('income', 40000)] }), 30)
  expect(row(a, 'Suggested savings')).toBe('₹12,000')
  expect(row(a, 'Suggested spending')).toBe('₹28,000')
})

test('plan: a bill already paid is not taken off twice', () => {
  const a = moneyAnswer(
    'money-plan',
    facts({
      on: '2026-12-10',
      txns: [txn('income', 40000), txn('expense', 12000, '2026-12-05')],
      bills: [bill(12000, 5)],
    }),
    20,
  )
  // 40,000 - 8,000 saved - 12,000 rent already paid
  expect(text(a)).toContain('₹20,000 is left for the next 22 days')
})

test('plan: tax comes off first', () => {
  const a = moneyAnswer(
    'money-plan',
    facts({ txns: [txn('income', 40000)], settings: { taxSetAsidePercent: 10 } }),
    20,
  )
  expect(row(a, 'Tax to set aside')).toBe('₹4,000')
  expect(row(a, 'Suggested spending')).toBe('₹28,000')
})

test('plan: with no income it asks for it instead of guessing', () => {
  const a = moneyAnswer('money-plan', facts({ month: { expectedIncomePaise: 5000000 } }), 20)
  expect(a.rows).toBeUndefined()
  expect(text(a)).toContain("haven't recorded any income")
})

test('plan: never suggests saving more than bills leave', () => {
  const a = moneyAnswer(
    'money-plan',
    facts({ txns: [txn('income', 10000)], bills: [bill(9000)] }),
    20,
  )
  expect(row(a, 'Suggested savings')).toBe('₹1,000')
  expect(row(a, 'Suggested spending')).toBe('₹0')
  expect(text(a)).toContain('less than 20%')
})

test('plan: bills larger than income leave nothing to split', () => {
  const a = moneyAnswer(
    'money-plan',
    facts({ txns: [txn('income', 10000)], bills: [bill(12000)] }),
    20,
  )
  expect(row(a, 'Suggested savings')).toBeUndefined()
  expect(text(a)).toContain('nothing left to split')
})

test('plan: compares with usual spending and the cushion target', () => {
  const a = moneyAnswer(
    'money-plan',
    facts({
      txns: [txn('income', 40000), txn('expense', 30000, '2026-11-10')],
      settings: { savingsPaise: 1000000 },
    }),
    20,
  )
  expect(text(a)).toContain('which fits this plan')
  // 3 months x 30,000 - 10,000 saved, at 8,000 a month
  expect(text(a)).toContain('cushion target of 3 months in about 10 months')
})

test('bills: lists this month and says what is still due', () => {
  const a = moneyAnswer(
    'money-bills',
    facts({
      on: '2026-12-10',
      bills: [
        bill(12000, 5),
        bill(700, 22, { name: 'Internet' }),
        bill(9000, 12, { name: 'Insurance', everyMonths: 12, dueMonth: 3 }),
      ],
    }),
    20,
  )
  expect(a.lines[0]).toBe('₹12,700 of bills this month, ₹700 still due.')
  expect(a.rows?.map((r) => r.label)).toEqual([
    'Rent, was due on the 5th',
    'Internet, due on the 22nd',
  ])
  expect(text(a)).toContain('average ₹13,450 a month')
})

test('today: matches the overview figure', () => {
  const f = facts({ txns: [txn('income', 31000)] })
  expect(moneyAnswer('money-today', f, 20).lines[0]).toBe('₹1,000 a day, for 31 days.')
})

test('spending and cushion say so when there is nothing to work from', () => {
  expect(moneyAnswer('money-spending', facts({}), 20).lines[0]).toBe(
    'Nothing spent yet this month.',
  )
  expect(moneyAnswer('money-cushion', facts({}), 20).lines[0]).toContain('one earlier month')
})

test('reads a percentage typed into the question', () => {
  expect(percentIn('what if I save 30%?')).toBe(30)
  expect(percentIn('save 25 percent')).toBe(25)
  expect(percentIn('save 100%')).toBeNull()
  expect(percentIn('how much to save')).toBeNull()
})
