import { useCallback, useMemo } from 'react'
import { useActions, useCategories, useMerchantRules } from '@/data/hooks'
import { useToast } from '@/components/ui/Toast'
import { merchantKey } from '@/lib/parse/quickAdd'
import { formatINR } from '@/lib/finance/money'
import type { ISODate } from '@/lib/finance/dates'
import type { Category, Transaction } from '@/data/types'

export type Draft = {
  kind: 'expense' | 'income'
  amountPaise: number
  occurredOn: ISODate
  categoryId: string | null
  payee: string | null
  categorySource: Transaction['categorySource']
  confidence: number | null
}

/** Turns a parser hint (a category name or an id) into a category id. */
export function resolveCategory(hint: string | null, categories: Category[]): string | null {
  if (!hint) return null
  const byId = categories.find((c) => c.id === hint)
  if (byId) return byId.id
  const byName = categories.find((c) => c.name.toLowerCase() === hint.toLowerCase() && !c.archived)
  return byName?.id ?? null
}

/** Shared by the desktop quick-add bar and the phone keypad screen. */
export function useSaveEntry() {
  const categories = useCategories().data ?? []
  const rules = useMerchantRules().data ?? []
  const { addTransaction, deleteTransaction, rememberMerchant } = useActions()
  const toast = useToast()

  const learned = useMemo(
    () => Object.fromEntries(rules.map((r) => [r.merchantKey, r.categoryId])),
    [rules],
  )

  const save = useCallback(
    async (d: Draft) => {
      const saved = await addTransaction({
        kind: d.kind,
        amountPaise: d.amountPaise,
        occurredOn: d.occurredOn,
        categoryId: d.categoryId,
        payee: d.payee,
        categorySource: d.categoryId ? d.categorySource : null,
        confidence: d.categoryId ? d.confidence : null,
      })
      // A category the person picked themselves is remembered for next time.
      if (d.categoryId && d.payee && d.categorySource === 'user') {
        const key = merchantKey(d.payee)
        if (key) await rememberMerchant(key, d.categoryId)
      }
      const where = categories.find((c) => c.id === d.categoryId)?.name
      toast.show(
        `Added ${formatINR(d.amountPaise)}${where ? ` to ${where}` : ''}${saved.unsynced ? '. Waiting to sync' : ''}`,
        () => void deleteTransaction(saved.id),
      )
      return saved
    },
    [addTransaction, deleteTransaction, rememberMerchant, categories, toast],
  )

  return { save, categories, learned }
}
