import { useMemo } from 'react'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { addMonths, monthStart, type ISODate } from '@/lib/finance/dates'
import { useAppData, useStore } from './AppData'
import { useQueued, withQueued } from './outbox'
import type { Budget, NewBill, NewGoal, NewTransaction, Settings, Transaction } from './types'

function useKey() {
  return useAppData().storeKey
}

export function useSettings() {
  const store = useStore()
  const key = useKey()
  return useQuery({ queryKey: [key, 'settings'], queryFn: () => store.getSettings() })
}

export function useCategories() {
  const store = useStore()
  const key = useKey()
  return useQuery({ queryKey: [key, 'categories'], queryFn: () => store.listCategories() })
}

export function useTransactions(from: ISODate, to: ISODate) {
  const store = useStore()
  const key = useKey()
  const qc = useQueryClient()
  const queued = useQueued(key.startsWith('user:') ? key.slice(5) : null)
  const query = useQuery({
    queryKey: [key, 'transactions', from, to],
    queryFn: () => store.listTransactions({ from, to }),
    // Offline on a later day, the date range is new, so use the saved entries that cover it.
    placeholderData: () => (navigator.onLine ? undefined : savedTransactions(qc, key, from, to)),
  })
  const data = useMemo(
    () => query.data && withQueued(query.data, queued, from, to),
    [query.data, queued, from, to],
  )
  return { ...query, data }
}

export function savedTransactions(
  qc: QueryClient,
  key: string,
  from: ISODate,
  to: ISODate,
): Transaction[] | undefined {
  const newest = qc
    .getQueryCache()
    .findAll({ queryKey: [key, 'transactions'] })
    .filter((q) => q.state.data !== undefined && String(q.queryKey[2]) <= from)
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0]
  return (newest?.state.data as Transaction[] | undefined)?.filter(
    (t) => t.occurredOn >= from && t.occurredOn <= to,
  )
}

/** The current month and the three before it, enough for averages and the income range. */
export function useRecentTransactions(today: ISODate) {
  const from = addMonths(monthStart(today), -3)
  return useTransactions(from, today)
}

export function useMonthRow(month: ISODate) {
  const store = useStore()
  const key = useKey()
  return useQuery({ queryKey: [key, 'month', month], queryFn: () => store.getMonth(month) })
}

export function useBudgets(month: ISODate) {
  const store = useStore()
  const key = useKey()
  return useQuery({ queryKey: [key, 'budgets', month], queryFn: () => store.listBudgets(month) })
}

export function useBills() {
  const store = useStore()
  const key = useKey()
  return useQuery({ queryKey: [key, 'bills'], queryFn: () => store.listBills() })
}

export function useGoals() {
  const store = useStore()
  const key = useKey()
  return useQuery({ queryKey: [key, 'goals'], queryFn: () => store.listGoals() })
}

export function useMerchantRules() {
  const store = useStore()
  const key = useKey()
  return useQuery({ queryKey: [key, 'rules'], queryFn: () => store.listMerchantRules() })
}

/** Small data, so after any change everything is simply refetched. */
export function useInvalidate() {
  const qc = useQueryClient()
  const key = useKey()
  return () => qc.invalidateQueries({ queryKey: [key] })
}

export function useActions() {
  const store = useStore()
  const invalidate = useInvalidate()
  const run =
    <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
    async (...a: A) => {
      const r = await fn(...a)
      await invalidate()
      return r
    }
  return {
    addTransaction: run((t: NewTransaction) => store.addTransaction(t)),
    updateTransaction: run((id: string, p: Partial<NewTransaction>) =>
      store.updateTransaction(id, p),
    ),
    deleteTransaction: run((id: string) => store.deleteTransaction(id)),
    restoreTransaction: run((t: Transaction) => store.restoreTransaction(t)),
    updateSettings: run((p: Partial<Settings>) => store.updateSettings(p)),
    upsertMonth: run(
      (m: ISODate, p: { carriedOverPaise?: number; expectedIncomePaise?: number | null }) =>
        store.upsertMonth(m, p),
    ),
    addCategory: run((name: string) => store.addCategory(name)),
    updateCategory: run((id: string, p: { name?: string; archived?: boolean }) =>
      store.updateCategory(id, p),
    ),
    upsertBudget: run((b: Omit<Budget, 'id'>) => store.upsertBudget(b)),
    deleteBudget: run((id: string) => store.deleteBudget(id)),
    addBill: run((b: NewBill) => store.addBill(b)),
    updateBill: run((id: string, p: Partial<NewBill>) => store.updateBill(id, p)),
    deleteBill: run((id: string) => store.deleteBill(id)),
    addGoal: run((g: NewGoal) => store.addGoal(g)),
    updateGoal: run((id: string, p: Partial<NewGoal>) => store.updateGoal(id, p)),
    deleteGoal: run((id: string) => store.deleteGoal(id)),
    rememberMerchant: run((merchantKey: string, categoryId: string) =>
      store.upsertMerchantRule({ merchantKey, categoryId }),
    ),
  }
}
