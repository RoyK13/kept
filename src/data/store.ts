import type { ISODate } from '@/lib/finance/dates'
import type {
  Budget,
  BillRow,
  Category,
  ExportBundle,
  Goal,
  NewGoal,
  MerchantRule,
  MonthRow,
  NewBill,
  NewTransaction,
  Settings,
  Transaction,
} from './types'

/** Everything the app needs from storage. One implementation talks to Supabase, one is in memory (demo). */
export interface Store {
  readonly kind: 'demo' | 'supabase'

  getSettings(): Promise<Settings>
  updateSettings(patch: Partial<Settings>): Promise<Settings>

  listCategories(): Promise<Category[]>
  /** Adds a category with the next colour. The name must already be checked with categoryNameProblem. */
  addCategory(name: string): Promise<Category>
  /** Renames, or deletes (archived: true) and restores (archived: false). Deleted categories stay on past entries. */
  updateCategory(id: string, patch: { name?: string; archived?: boolean }): Promise<Category>

  /** Inclusive range of calendar days. */
  listTransactions(range: { from: ISODate; to: ISODate }): Promise<Transaction[]>
  addTransaction(input: NewTransaction): Promise<Transaction>
  updateTransaction(id: string, patch: Partial<NewTransaction>): Promise<Transaction>
  deleteTransaction(id: string): Promise<void>
  /** Puts a deleted transaction back (used by Undo). */
  restoreTransaction(txn: Transaction): Promise<Transaction>

  getMonth(month: ISODate): Promise<MonthRow>
  upsertMonth(month: ISODate, patch: Partial<Omit<MonthRow, 'month'>>): Promise<MonthRow>

  listBudgets(month: ISODate): Promise<Budget[]>
  upsertBudget(b: Omit<Budget, 'id'>): Promise<Budget>
  deleteBudget(id: string): Promise<void>

  listBills(): Promise<BillRow[]>
  addBill(b: NewBill): Promise<BillRow>
  updateBill(id: string, patch: Partial<NewBill>): Promise<BillRow>
  deleteBill(id: string): Promise<void>

  listGoals(): Promise<Goal[]>
  addGoal(g: NewGoal): Promise<Goal>
  updateGoal(id: string, patch: Partial<NewGoal>): Promise<Goal>
  deleteGoal(id: string): Promise<void>

  listMerchantRules(): Promise<MerchantRule[]>
  upsertMerchantRule(rule: MerchantRule): Promise<void>

  exportAll(): Promise<ExportBundle>
  deleteAccount(): Promise<void>
}
