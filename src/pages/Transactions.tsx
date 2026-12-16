import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { CaretLeft, CaretRight, MagnifyingGlass } from '@phosphor-icons/react'
import { addMonths, daysInMonth, monthStart } from '@/lib/finance/dates'
import { formatINR } from '@/lib/finance/money'
import { catColor, dayLabel, monthLabel } from '@/lib/format'
import { merchantKey } from '@/lib/parse/quickAdd'
import { useToday } from '@/lib/useToday'
import { useActions, useCategories, useTransactions } from '@/data/hooks'
import { useOnline } from '@/data/offline'
import type { Transaction } from '@/data/types'
import { Chip } from '@/components/ui/Chip'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import { useFreshIds } from '@/lib/motion'
import { EditDialog } from '@/features/transactions/EditDialog'

const iconBtn =
  'grid size-7 place-items-center rounded-ctl border border-ring bg-surface text-ink-2 disabled:opacity-40'

/** Entries that are not completed are shown plainly and kept out of the totals. */
const STATE_LABEL: Partial<Record<Transaction['status'], string>> = {
  excluded: 'Not counted',
  pending: 'Pending',
  failed: 'Failed',
  reversed: 'Reversed',
}

export default function Transactions() {
  const today = useToday()
  const thisMonth = monthStart(today)
  const [month, setMonth] = useState(thisMonth)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Transaction | null>(null)
  const toast = useToast()
  const { updateTransaction, rememberMerchant } = useActions()

  const filterCat = params.get('category')
  const needsCategory = params.get('needs') === 'category'

  const to = `${month.slice(0, 7)}-${String(daysInMonth(month)).padStart(2, '0')}`
  const txns = useTransactions(month, to)
  const online = useOnline()
  const categories = useCategories()

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (txns.data ?? []).filter((t) => {
      if (needsCategory && !(t.kind === 'expense' && t.categoryId === null)) return false
      if (filterCat === 'none' && t.categoryId !== null) return false
      if (filterCat && filterCat !== 'none' && t.categoryId !== filterCat) return false
      if (q && !`${t.payee ?? ''} ${t.note ?? ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [txns.data, query, filterCat, needsCategory])

  const groups = useMemo(() => {
    const m = new Map<string, Transaction[]>()
    for (const t of shown) m.set(t.occurredOn, [...(m.get(t.occurredOn) ?? []), t])
    return [...m.entries()]
  }, [shown])
  const fresh = useFreshIds(shown.map((t) => t.id))

  function setFilter(next: Record<string, string | null>) {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(next)) {
      if (v === null) p.delete(k)
      else p.set(k, v)
    }
    setParams(p, { replace: true })
  }

  /** One tap files a transaction; the same payee elsewhere in this list is filed too, and remembered. */
  async function file(t: Transaction, categoryId: string) {
    const key = t.payee ? merchantKey(t.payee) : ''
    const same = key
      ? (txns.data ?? []).filter(
          (x) => x.id !== t.id && x.categoryId === null && x.payee && merchantKey(x.payee) === key,
        )
        // Offline, only entries still on this device can be changed.
        .filter((x) => navigator.onLine || x.unsynced)
      : []
    await updateTransaction(t.id, { categoryId, categorySource: 'user', confidence: null })
    await Promise.all(
      same.map((x) =>
        updateTransaction(x.id, { categoryId, categorySource: 'learned', confidence: 1 }),
      ),
    )
    if (key) await rememberMerchant(key, categoryId)
    const name = categories.data?.find((c) => c.id === categoryId)?.name
    toast.show(
      key
        ? `Remembered: ${t.payee} is ${name}${same.length ? `. ${same.length} more updated.` : '.'}`
        : `Filed under ${name}`,
    )
  }

  const cats = categories.data ?? []

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center gap-2 text-xl font-semibold tracking-tight">
        <button
          type="button"
          aria-label="Previous month"
          className={iconBtn}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <CaretLeft size={14} />
        </button>
        <h1>{monthLabel(month)}</h1>
        <button
          type="button"
          aria-label="Next month"
          className={iconBtn}
          disabled={month >= thisMonth}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <CaretRight size={14} />
        </button>
      </div>

      <div className="mb-3 flex h-10 items-center gap-2 rounded-ctl border border-ctl bg-surface px-3">
        <MagnifyingGlass size={16} className="text-ink-2" />
        <input
          aria-label="Search transactions"
          placeholder="Search payee or note"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-ink-2"
        />
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
        <Chip
          selected={!filterCat && !needsCategory}
          onClick={() => setFilter({ category: null, needs: null })}
        >
          All
        </Chip>
        <Chip
          selected={needsCategory}
          onClick={() => setFilter({ needs: needsCategory ? null : 'category', category: null })}
        >
          Needs a category
        </Chip>
        {cats
          .filter((c) => !c.archived)
          .map((c) => (
            <Chip
              key={c.id}
              selected={filterCat === c.id}
              onClick={() => setFilter({ category: filterCat === c.id ? null : c.id, needs: null })}
            >
              {c.name}
            </Chip>
          ))}
      </div>

      {!txns.data && !online ? (
        <EmptyState
          title="Not saved on this device"
          body="Connect to the internet to see this month."
        />
      ) : txns.isPending ? (
        <div className="grid gap-2" aria-busy="true">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : txns.isError && !txns.data ? (
        <EmptyState title="Could not load transactions" body="Check your connection and refresh." />
      ) : groups.length === 0 ? (
        <EmptyState
          title={needsCategory ? 'Everything has a category' : 'Nothing here'}
          body={
            needsCategory
              ? 'Nothing needs your attention.'
              : txns.data?.length
                ? 'No transactions match your search.'
                : 'No transactions in this month yet.'
          }
        />
      ) : (
        <div className="grid gap-5">
          {groups.map(([date, list]) => (
            <section key={date} aria-label={dayLabel(date, today)}>
              <h2 className="mb-1 text-xs font-medium text-ink-2">{dayLabel(date, today)}</h2>
              <ul className="rounded-card border border-ring bg-surface">
                {list.map((t) => {
                  const cat = cats.find((c) => c.id === t.categoryId)
                  const uncategorised =
                    t.kind === 'expense' && t.categoryId === null && t.status === 'completed'
                  const state = STATE_LABEL[t.status]
                  return (
                    <li
                      key={t.id}
                      className={`border-b border-grid px-4 py-3 last:border-0${fresh.has(t.id) ? ' row-fresh' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => setEditing(t)}
                        className="flex w-full items-center justify-between gap-3 text-left"
                        aria-label={`Edit ${t.payee ?? 'transaction'}, ${formatINR(t.amountPaise)}`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-medium">
                            {t.payee || (t.kind === 'income' ? 'Income' : 'Expense')}
                          </span>
                          <span className="text-xs text-ink-2">
                            {t.unsynced && (
                              <span className="mr-1.5 font-medium">
                                {t.syncError ? 'Not accepted' : 'Waiting to sync'} ·
                              </span>
                            )}
                            {state && <span className="mr-1.5 font-medium">{state} ·</span>}
                            {t.kind === 'income' ? (
                              'Income'
                            ) : (
                              <>
                                <span
                                  className="mr-1.5 inline-block size-[9px] rounded-[3px]"
                                  style={{ background: cat ? catColor(cat.slot) : 'var(--axis)' }}
                                />
                                {cat?.name ?? 'No category'}
                              </>
                            )}
                          </span>
                        </span>
                        <span
                          className={`tabular text-[13.5px] font-medium ${state ? 'text-ink-2' : t.kind === 'income' ? 'text-good' : 'text-bad'}`}
                        >
                          {formatINR(t.kind === 'income' ? t.amountPaise : -t.amountPaise, {
                            signed: true,
                          })}
                        </span>
                      </button>
                      {uncategorised && (
                        <div
                          className="mt-2 flex flex-wrap gap-1.5"
                          role="group"
                          aria-label={`Pick a category for ${t.payee ?? 'this expense'}`}
                        >
                          {cats
                            .filter((c) => !c.archived)
                            .map((c) => (
                              <Chip key={c.id} onClick={() => void file(t, c.id)}>
                                {c.name}
                              </Chip>
                            ))}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <EditDialog txn={editing} categories={cats} today={today} onClose={() => setEditing(null)} />
    </div>
  )
}
