import type { ISODate } from '@/lib/finance/dates'
import type { Paise } from '@/lib/finance/money'

export type Category = {
  id: string
  name: string
  slot: number
  sortOrder: number
  archived: boolean
}

export type Transaction = {
  id: string
  kind: 'expense' | 'income'
  amountPaise: Paise
  categoryId: string | null
  occurredOn: ISODate
  payee: string | null
  note: string | null
  source: 'manual' | 'statement' | 'share' | 'sms'
  upiRef: string | null
  /** 'excluded' is money that only moves between your own accounts, such as a card bill payment. It is not counted. */
  status: 'completed' | 'pending' | 'failed' | 'reversed' | 'excluded'
  categorySource: 'rule' | 'learned' | 'ai' | 'user' | null
  confidence: number | null
  /** Set only on entries still waiting on this device to be sent. */
  unsynced?: boolean
  /** Why the server refused a waiting entry. */
  syncError?: string | null
}

export type NewTransaction = Pick<Transaction, 'kind' | 'amountPaise' | 'occurredOn'> &
  Partial<Omit<Transaction, 'kind' | 'amountPaise' | 'occurredOn'>>

export type Settings = {
  currency: string
  incomePattern: 'fixed' | 'irregular'
  typicalIncomePaise: Paise | null
  cushionTargetMonths: number
  savingsPaise: Paise
  savingsUpdatedOn: ISODate | null
  setAsideMonthlyPaise: Paise
  /** Share of each month's income held back for tax, from 0 to 60. */
  taxSetAsidePercent: number
  budgetMode: 'fixed' | 'percent'
  onboarded: boolean
}

export type MonthRow = {
  month: ISODate
  carriedOverPaise: Paise
  expectedIncomePaise: Paise | null
}

export type Budget = {
  id: string
  month: ISODate
  categoryId: string
  limitPaise: Paise | null
  percent: number | null
  rollover: boolean
}

export type BillRow = {
  id: string
  name: string
  amountPaise: Paise
  dueDay: number
  /** How often it is paid: 1 = every month, 3 = quarterly, 6 = twice a year, 12 = yearly. */
  everyMonths: number
  /** For bills paid less often than monthly: a month (1 to 12) in which it falls. Null for monthly bills. */
  dueMonth: number | null
  categoryId: string | null
  active: boolean
}
export type NewBill = Omit<BillRow, 'id'>

export type Goal = {
  id: string
  name: string
  targetPaise: Paise
  savedPaise: Paise
  /** The day the person wants to have it by. Optional. */
  targetDate: string | null
}
export type NewGoal = Omit<Goal, 'id'>

export type MerchantRule = { merchantKey: string; categoryId: string }

export type ExportBundle = {
  exportedAt: string
  settings: Settings
  categories: Category[]
  transactions: Transaction[]
  months: MonthRow[]
  budgets: Budget[]
  bills: BillRow[]
  goals: Goal[]
  merchantRules: MerchantRule[]
}
