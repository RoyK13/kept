import { cleanCategoryName, nextSlot, nextSortOrder } from '@/lib/categories'
import type { SupabaseClient } from '@supabase/supabase-js'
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

type Row = Record<string, unknown>

const mapSettings = (r: Row): Settings => ({
  currency: r.currency as string,
  incomePattern: r.income_pattern as Settings['incomePattern'],
  typicalIncomePaise: (r.typical_income_paise as number | null) ?? null,
  cushionTargetMonths: Number(r.cushion_target_months),
  savingsPaise: r.savings_paise as number,
  savingsUpdatedOn: (r.savings_updated_on as string | null) ?? null,
  setAsideMonthlyPaise: r.set_aside_monthly_paise as number,
  // Missing until supabase/tax_set_aside.sql has been run, which is the same as 0.
  taxSetAsidePercent: Number(r.tax_set_aside_percent ?? 0),
  budgetMode: r.budget_mode as Settings['budgetMode'],
  onboarded: r.onboarded as boolean,
})

const settingsToRow = (p: Partial<Settings>): Row => {
  const m: Record<keyof Settings, string> = {
    currency: 'currency',
    incomePattern: 'income_pattern',
    typicalIncomePaise: 'typical_income_paise',
    cushionTargetMonths: 'cushion_target_months',
    savingsPaise: 'savings_paise',
    savingsUpdatedOn: 'savings_updated_on',
    setAsideMonthlyPaise: 'set_aside_monthly_paise',
    taxSetAsidePercent: 'tax_set_aside_percent',
    budgetMode: 'budget_mode',
    onboarded: 'onboarded',
  }
  const out: Row = {}
  for (const k of Object.keys(p) as Array<keyof Settings>) out[m[k]] = p[k]
  return out
}

const mapCategory = (r: Row): Category => ({
  id: r.id as string,
  name: r.name as string,
  slot: r.slot as number,
  sortOrder: r.sort_order as number,
  archived: r.archived as boolean,
})

const mapTxn = (r: Row): Transaction => ({
  id: r.id as string,
  kind: r.kind as Transaction['kind'],
  amountPaise: r.amount_paise as number,
  categoryId: (r.category_id as string | null) ?? null,
  occurredOn: r.occurred_on as string,
  payee: (r.payee_raw as string | null) ?? null,
  note: (r.note as string | null) ?? null,
  source: r.source as Transaction['source'],
  upiRef: (r.upi_ref as string | null) ?? null,
  status: r.status as Transaction['status'],
  categorySource: (r.category_source as Transaction['categorySource']) ?? null,
  confidence: r.confidence === null || r.confidence === undefined ? null : Number(r.confidence),
})

const txnToRow = (t: Partial<Transaction>): Row => {
  const out: Row = {}
  if (t.id !== undefined) out.id = t.id
  if (t.kind !== undefined) out.kind = t.kind
  if (t.amountPaise !== undefined) out.amount_paise = t.amountPaise
  if (t.categoryId !== undefined) out.category_id = t.categoryId
  if (t.occurredOn !== undefined) out.occurred_on = t.occurredOn
  if (t.payee !== undefined) out.payee_raw = t.payee
  if (t.note !== undefined) out.note = t.note
  if (t.source !== undefined) out.source = t.source
  if (t.upiRef !== undefined) out.upi_ref = t.upiRef
  if (t.status !== undefined) out.status = t.status
  if (t.categorySource !== undefined) out.category_source = t.categorySource
  if (t.confidence !== undefined) out.confidence = t.confidence
  return out
}

const mapMonth = (r: Row): MonthRow => ({
  month: r.month as string,
  carriedOverPaise: r.carried_over_paise as number,
  expectedIncomePaise: (r.expected_income_paise as number | null) ?? null,
})

const mapBudget = (r: Row): Budget => ({
  id: r.id as string,
  month: r.month as string,
  categoryId: r.category_id as string,
  limitPaise: (r.limit_paise as number | null) ?? null,
  percent: r.percent === null || r.percent === undefined ? null : Number(r.percent),
  rollover: r.rollover as boolean,
})

const mapBill = (r: Row): BillRow => ({
  id: r.id as string,
  name: r.name as string,
  amountPaise: r.amount_paise as number,
  dueDay: r.due_day as number,
  // Missing until supabase/bills_repeat.sql has been run, which is the same as monthly.
  everyMonths: Number(r.every_months ?? 1),
  dueMonth: r.due_month == null ? null : Number(r.due_month),
  categoryId: (r.category_id as string | null) ?? null,
  active: r.active as boolean,
})

const mapGoal = (r: Row): Goal => ({
  id: r.id as string,
  name: r.name as string,
  targetPaise: Number(r.target_paise),
  savedPaise: Number(r.saved_paise),
  targetDate: (r.target_date as string | null) ?? null,
})

const mapRule = (r: Row): MerchantRule => ({
  merchantKey: r.merchant_key as string,
  categoryId: r.category_id as string,
})

function ok<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  // The code tells a refused entry apart from a lost connection.
  if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code })
  return res.data as T
}

/** The real backend. Every query is also filtered by row level security in the database. */
export function createSupabaseStore(db: SupabaseClient, userId: string): Store {
  const all = async (table: string): Promise<Row[]> => ok(await db.from(table).select('*')) as Row[]

  return {
    kind: 'supabase',

    async getSettings() {
      return mapSettings(
        ok(await db.from('user_settings').select('*').eq('user_id', userId).single()) as Row,
      )
    },
    async updateSettings(patch) {
      const row = settingsToRow(patch)
      return mapSettings(
        ok(
          await db.from('user_settings').update(row).eq('user_id', userId).select().single(),
        ) as Row,
      )
    },

    async listCategories() {
      const rows = ok(await db.from('categories').select('*').order('sort_order')) as Row[]
      return rows.map(mapCategory)
    },

    async addCategory(name) {
      const existing = (ok(await db.from('categories').select('*')) as Row[]).map(mapCategory)
      const row = {
        user_id: userId,
        name: cleanCategoryName(name),
        slot: nextSlot(existing),
        sort_order: nextSortOrder(existing),
      }
      return mapCategory(ok(await db.from('categories').insert(row).select().single()) as Row)
    },

    async updateCategory(id, patch) {
      const row: Row = {}
      if (patch.name !== undefined) row.name = cleanCategoryName(patch.name)
      if (patch.archived !== undefined) row.archived = patch.archived
      return mapCategory(
        ok(await db.from('categories').update(row).eq('id', id).select().single()) as Row,
      )
    },

    async listTransactions({ from, to }) {
      const rows = ok(
        await db
          .from('transactions')
          .select('*')
          .gte('occurred_on', from)
          .lte('occurred_on', to)
          .order('occurred_on', { ascending: false })
          .order('created_at', { ascending: false }),
      ) as Row[]
      return rows.map(mapTxn)
    },
    async addTransaction(input) {
      const row = { ...txnToRow(input), user_id: userId }
      return mapTxn(ok(await db.from('transactions').insert(row).select().single()) as Row)
    },
    async updateTransaction(id, patch) {
      return mapTxn(
        ok(
          await db.from('transactions').update(txnToRow(patch)).eq('id', id).select().single(),
        ) as Row,
      )
    },
    async deleteTransaction(id) {
      ok(await db.from('transactions').delete().eq('id', id))
    },
    async restoreTransaction(txn) {
      const row = { ...txnToRow(txn), user_id: userId }
      return mapTxn(ok(await db.from('transactions').insert(row).select().single()) as Row)
    },

    async getMonth(month) {
      const res = await db.from('months').select('*').eq('month', month).maybeSingle()
      const row = ok(res) as Row | null
      return row ? mapMonth(row) : { month, carriedOverPaise: 0, expectedIncomePaise: null }
    },
    async upsertMonth(month, patch) {
      const row: Row = { user_id: userId, month }
      if (patch.carriedOverPaise !== undefined) row.carried_over_paise = patch.carriedOverPaise
      if (patch.expectedIncomePaise !== undefined)
        row.expected_income_paise = patch.expectedIncomePaise
      return mapMonth(
        ok(
          await db.from('months').upsert(row, { onConflict: 'user_id,month' }).select().single(),
        ) as Row,
      )
    },

    async listBudgets(month) {
      return (ok(await db.from('budgets').select('*').eq('month', month)) as Row[]).map(mapBudget)
    },
    async upsertBudget(b) {
      const row = {
        user_id: userId,
        month: b.month,
        category_id: b.categoryId,
        limit_paise: b.limitPaise,
        percent: b.percent,
        rollover: b.rollover,
      }
      return mapBudget(
        ok(
          await db
            .from('budgets')
            .upsert(row, { onConflict: 'user_id,month,category_id' })
            .select()
            .single(),
        ) as Row,
      )
    },
    async deleteBudget(id) {
      ok(await db.from('budgets').delete().eq('id', id))
    },

    async listBills() {
      return (ok(await db.from('bills').select('*').order('due_day')) as Row[]).map(mapBill)
    },
    async addBill(b) {
      const row = {
        user_id: userId,
        name: b.name,
        amount_paise: b.amountPaise,
        due_day: b.dueDay,
        category_id: b.categoryId,
        active: b.active,
        // Only sent for bills that are not monthly, so monthly bills save before the SQL is run.
        ...(b.everyMonths > 1 ? { every_months: b.everyMonths, due_month: b.dueMonth } : {}),
      }
      return mapBill(ok(await db.from('bills').insert(row).select().single()) as Row)
    },
    async updateBill(id, patch) {
      const row: Row = {}
      if (patch.name !== undefined) row.name = patch.name
      if (patch.amountPaise !== undefined) row.amount_paise = patch.amountPaise
      if (patch.dueDay !== undefined) row.due_day = patch.dueDay
      if (patch.everyMonths !== undefined) row.every_months = patch.everyMonths
      if (patch.dueMonth !== undefined) row.due_month = patch.dueMonth
      if (patch.categoryId !== undefined) row.category_id = patch.categoryId
      if (patch.active !== undefined) row.active = patch.active
      return mapBill(ok(await db.from('bills').update(row).eq('id', id).select().single()) as Row)
    },
    async deleteBill(id) {
      ok(await db.from('bills').delete().eq('id', id))
    },

    async listGoals() {
      return (ok(await db.from('goals').select('*').order('created_at')) as Row[]).map(mapGoal)
    },
    async addGoal(g) {
      const row = {
        user_id: userId,
        name: g.name,
        target_paise: g.targetPaise,
        saved_paise: g.savedPaise,
        target_date: g.targetDate,
      }
      return mapGoal(ok(await db.from('goals').insert(row).select().single()) as Row)
    },
    async updateGoal(id, patch) {
      const row: Row = {}
      if (patch.name !== undefined) row.name = patch.name
      if (patch.targetPaise !== undefined) row.target_paise = patch.targetPaise
      if (patch.savedPaise !== undefined) row.saved_paise = patch.savedPaise
      if (patch.targetDate !== undefined) row.target_date = patch.targetDate
      return mapGoal(ok(await db.from('goals').update(row).eq('id', id).select().single()) as Row)
    },
    async deleteGoal(id) {
      ok(await db.from('goals').delete().eq('id', id))
    },

    async listMerchantRules() {
      return (await all('merchant_rules')).map(mapRule)
    },
    async upsertMerchantRule(rule) {
      ok(
        await db
          .from('merchant_rules')
          .upsert(
            { user_id: userId, merchant_key: rule.merchantKey, category_id: rule.categoryId },
            { onConflict: 'user_id,merchant_key' },
          ),
      )
    },

    async exportAll(): Promise<ExportBundle> {
      const [settings, categories, transactions, months, budgets, bills, goals, rules] =
        await Promise.all([
          this.getSettings(),
          this.listCategories(),
          db
            .from('transactions')
            .select('*')
            .order('occurred_on')
            .then((r) => (ok(r) as Row[]).map(mapTxn)),
          all('months').then((rs) => rs.map(mapMonth)),
          all('budgets').then((rs) => rs.map(mapBudget)),
          this.listBills(),
          // Before supabase/goals.sql has been run there is no goals table: export none rather than fail.
          this.listGoals().catch(() => []),
          this.listMerchantRules(),
        ])
      return {
        exportedAt: new Date().toISOString(),
        settings,
        categories,
        transactions,
        months,
        budgets,
        bills,
        goals,
        merchantRules: rules,
      }
    },

    async deleteAccount() {
      const { error } = await db.functions.invoke('delete-account')
      if (error) throw new Error(error.message)
      await db.auth.signOut()
    },
  }
}
