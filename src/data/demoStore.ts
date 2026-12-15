import { addDays, addMonths, monthStart, toISO, type ISODate } from '@/lib/finance/dates'
import { rupeesToPaise as R } from '@/lib/finance/money'
import { cleanCategoryName, nextSlot, nextSortOrder } from '@/lib/categories'
import type { Store } from './store'
import type {
  Budget,
  BillRow,
  Goal,
  Category,
  ExportBundle,
  MerchantRule,
  MonthRow,
  Settings,
  Transaction,
} from './types'

const uid = () => crypto.randomUUID()

const DEFAULT_CATEGORIES: Array<[string, number]> = [
  ['Rent', 1],
  ['Food', 2],
  ['Transport', 3],
  ['Bills', 4],
  ['Fun', 5],
  ['Shopping', 6],
  ['Health', 7],
  ['Other', 8],
]

type Seed = {
  day: number
  kind: 'expense' | 'income'
  rupees: number
  cat: string | null
  payee: string
}

/** Sample months with made-up people and amounts. Nothing here is real data. */
function sampleFor(monthOffset: number): Seed[] {
  const base: Seed[] = [
    { day: 1, kind: 'expense', rupees: 12000, cat: 'Rent', payee: 'Rent to landlord' },
    { day: 3, kind: 'expense', rupees: 640, cat: 'Food', payee: 'Swiggy' },
    { day: 4, kind: 'expense', rupees: 220, cat: 'Transport', payee: 'Uber' },
    { day: 6, kind: 'expense', rupees: 1450, cat: 'Food', payee: "Groceries, Spencer's" },
    { day: 8, kind: 'expense', rupees: 520, cat: 'Fun', payee: 'Movie tickets' },
    { day: 9, kind: 'expense', rupees: 760, cat: 'Transport', payee: 'Fuel' },
    { day: 10, kind: 'expense', rupees: 1950, cat: 'Bills', payee: 'Electricity' },
    { day: 12, kind: 'expense', rupees: 640, cat: 'Food', payee: 'Zomato' },
    { day: 13, kind: 'expense', rupees: 980, cat: 'Shopping', payee: 'Flipkart' },
    { day: 14, kind: 'expense', rupees: 900, cat: 'Bills', payee: 'Phone recharge' },
    {
      day: 2,
      kind: 'income',
      rupees: 22000 + monthOffset * 1500,
      cat: null,
      payee: 'Meera Studio, invoice',
    },
    {
      day: 11,
      kind: 'income',
      rupees: 12400 - monthOffset * 900,
      cat: null,
      payee: 'Rao Design, invoice',
    },
  ]
  return base
}

export function createDemoStore(today: ISODate = toISO(new Date())): Store {
  const thisMonth = monthStart(today)

  let settings: Settings = {
    currency: 'INR',
    incomePattern: 'irregular',
    typicalIncomePaise: R(34000),
    cushionTargetMonths: 3,
    savingsPaise: R(86000),
    savingsUpdatedOn: addDays(today, -9),
    setAsideMonthlyPaise: R(2000),
    taxSetAsidePercent: 0,
    budgetMode: 'fixed',
    onboarded: true,
  }

  const categories: Category[] = DEFAULT_CATEGORIES.map(([name, slot], i) => ({
    id: uid(),
    name,
    slot,
    sortOrder: i + 1,
    archived: false,
  }))
  const catId = (name: string | null) => (name ? categories.find((c) => c.name === name)!.id : null)

  const transactions = new Map<string, Transaction>()
  for (let back = 0; back <= 3; back++) {
    const month = addMonths(thisMonth, -back)
    for (const s of sampleFor(back)) {
      const date = `${month.slice(0, 7)}-${String(s.day).padStart(2, '0')}`
      if (date > today) continue
      const id = uid()
      transactions.set(id, {
        id,
        kind: s.kind,
        amountPaise: R(s.rupees),
        categoryId: catId(s.cat),
        occurredOn: date,
        payee: s.payee,
        note: null,
        source: 'manual',
        upiRef: null,
        status: 'completed',
        categorySource: s.cat ? 'user' : null,
        confidence: null,
      })
    }
  }

  const months = new Map<ISODate, MonthRow>([
    [thisMonth, { month: thisMonth, carriedOverPaise: R(7000), expectedIncomePaise: null }],
  ])

  const budgets = new Map<string, Budget>()
  const limits: Array<[string, number]> = [
    ['Rent', 12000],
    ['Food', 8000],
    ['Transport', 3000],
    ['Bills', 4000],
    ['Fun', 3500],
    ['Shopping', 2500],
  ]
  for (const [name, rupees] of limits) {
    const id = uid()
    budgets.set(id, {
      id,
      month: thisMonth,
      categoryId: catId(name)!,
      limitPaise: R(rupees),
      percent: null,
      rollover: false,
    })
  }

  const bills = new Map<string, BillRow>()
  for (const b of [
    { name: 'Rent', rupees: 12000, dueDay: 1, cat: 'Rent' },
    { name: 'Internet', rupees: 899, dueDay: 20, cat: 'Bills' },
    { name: 'Phone', rupees: 2501, dueDay: 28, cat: 'Bills' },
  ]) {
    const id = uid()
    bills.set(id, {
      id,
      name: b.name,
      amountPaise: R(b.rupees),
      dueDay: b.dueDay,
      everyMonths: 1,
      dueMonth: null,
      categoryId: catId(b.cat),
      active: true,
    })
  }

  const goals = new Map<string, Goal>()

  const rules = new Map<string, MerchantRule>()

  const need = <T>(v: T | undefined, what: string): T => {
    if (v === undefined) throw new Error(`${what} not found`)
    return v
  }

  return {
    kind: 'demo',

    async getSettings() {
      return { ...settings }
    },
    async updateSettings(patch) {
      settings = { ...settings, ...patch }
      return { ...settings }
    },

    async listCategories() {
      return categories.map((c) => ({ ...c }))
    },
    async updateCategory(id, patch) {
      const c = categories.find((x) => x.id === id)
      if (!c) throw new Error('Category not found')
      if (patch.name !== undefined) c.name = cleanCategoryName(patch.name)
      if (patch.archived !== undefined) c.archived = patch.archived
      return { ...c }
    },
    async addCategory(name) {
      const c: Category = {
        id: uid(),
        name: cleanCategoryName(name),
        slot: nextSlot(categories),
        sortOrder: nextSortOrder(categories),
        archived: false,
      }
      categories.push(c)
      return { ...c }
    },

    async listTransactions({ from, to }) {
      return [...transactions.values()]
        .filter((t) => t.occurredOn >= from && t.occurredOn <= to)
        .sort((a, b) => (a.occurredOn === b.occurredOn ? 0 : a.occurredOn < b.occurredOn ? 1 : -1))
        .map((t) => ({ ...t }))
    },
    async addTransaction(input) {
      const t: Transaction = {
        id: uid(),
        categoryId: null,
        payee: null,
        note: null,
        source: 'manual',
        upiRef: null,
        status: 'completed',
        categorySource: null,
        confidence: null,
        ...input,
      }
      transactions.set(t.id, t)
      return { ...t }
    },
    async updateTransaction(id, patch) {
      const cur = need(transactions.get(id), 'Transaction')
      const next = { ...cur, ...patch } as Transaction
      transactions.set(id, next)
      return { ...next }
    },
    async deleteTransaction(id) {
      transactions.delete(id)
    },
    async restoreTransaction(txn) {
      transactions.set(txn.id, { ...txn })
      return { ...txn }
    },

    async getMonth(month) {
      return { ...(months.get(month) ?? { month, carriedOverPaise: 0, expectedIncomePaise: null }) }
    },
    async upsertMonth(month, patch) {
      const cur = months.get(month) ?? { month, carriedOverPaise: 0, expectedIncomePaise: null }
      const next = { ...cur, ...patch, month }
      months.set(month, next)
      return { ...next }
    },

    async listBudgets(month) {
      return [...budgets.values()].filter((b) => b.month === month).map((b) => ({ ...b }))
    },
    async upsertBudget(b) {
      const existing = [...budgets.values()].find(
        (x) => x.month === b.month && x.categoryId === b.categoryId,
      )
      const next: Budget = { id: existing?.id ?? uid(), ...b }
      budgets.set(next.id, next)
      return { ...next }
    },
    async deleteBudget(id) {
      budgets.delete(id)
    },

    async listBills() {
      return [...bills.values()].map((b) => ({ ...b }))
    },
    async addBill(b) {
      const row = { id: uid(), ...b }
      bills.set(row.id, row)
      return { ...row }
    },
    async updateBill(id, patch) {
      const next = { ...need(bills.get(id), 'Bill'), ...patch }
      bills.set(id, next)
      return { ...next }
    },
    async deleteBill(id) {
      bills.delete(id)
    },

    async listGoals() {
      return [...goals.values()].map((g) => ({ ...g }))
    },
    async addGoal(g) {
      const row = { id: uid(), ...g }
      goals.set(row.id, row)
      return { ...row }
    },
    async updateGoal(id, patch) {
      const next = { ...need(goals.get(id), 'Goal'), ...patch }
      goals.set(id, next)
      return { ...next }
    },
    async deleteGoal(id) {
      goals.delete(id)
    },

    async listMerchantRules() {
      return [...rules.values()].map((r) => ({ ...r }))
    },
    async upsertMerchantRule(rule) {
      rules.set(rule.merchantKey, { ...rule })
    },

    async exportAll(): Promise<ExportBundle> {
      return {
        exportedAt: new Date().toISOString(),
        settings: { ...settings },
        categories: categories.map((c) => ({ ...c })),
        transactions: [...transactions.values()].map((t) => ({ ...t })),
        months: [...months.values()].map((m) => ({ ...m })),
        budgets: [...budgets.values()].map((b) => ({ ...b })),
        bills: [...bills.values()].map((b) => ({ ...b })),
        goals: [...goals.values()].map((g) => ({ ...g })),
        merchantRules: [...rules.values()].map((r) => ({ ...r })),
      }
    },
    async deleteAccount() {
      transactions.clear()
      months.clear()
      budgets.clear()
      bills.clear()
      goals.clear()
      rules.clear()
    },
  }
}
