import { useEffect, useRef, useState } from 'react'
import { DotsThreeVertical } from '@phosphor-icons/react'
import { addMonths, monthStart } from '@/lib/finance/dates'
import { formatINR, rupeesToPaise } from '@/lib/finance/money'
import { catColor, parseRupees } from '@/lib/format'
import { categoryNameProblem, cleanCategoryName, MAX_CATEGORY_NAME } from '@/lib/categories'
import { useToday } from '@/lib/useToday'
import {
  useActions,
  useBills,
  useBudgets,
  useCategories,
  useMonthRow,
  useSettings,
} from '@/data/hooks'
import type { BillRow, Budget, Category } from '@/data/types'
import { GoalsCard } from '@/features/goals/GoalsCard'
import { Button } from '@/components/ui/Button'
import { Card, CardTitle } from '@/components/ui/Card'
import { Chip } from '@/components/ui/Chip'
import { EmptyState } from '@/components/ui/EmptyState'
import { Segmented } from '@/components/ui/Segmented'
import { Skeleton } from '@/components/ui/Skeleton'
import { incomeBasis, budgetLimit } from '@/features/overview/buildDashboard'

const field = 'h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm'

export default function Budgets() {
  const today = useToday()
  const month = monthStart(today)
  const settings = useSettings()
  const categories = useCategories()
  const budgets = useBudgets(month)
  const prevBudgets = useBudgets(addMonths(month, -1))
  const bills = useBills()
  const monthRow = useMonthRow(month)
  const { updateSettings, upsertBudget, deleteBudget, addCategory, updateCategory } = useActions()

  const [note, setNote] = useState<string | null>(null)

  if (![settings, categories, budgets, bills, monthRow, prevBudgets].every((q) => q.isSuccess)) {
    return (
      <div aria-busy="true" className="mx-auto grid max-w-3xl gap-4">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  const s = settings.data!
  const cats = categories.data!.filter((c) => !c.archived)
  const basis = incomeBasis(monthRow.data!, s, 0)
  const total = budgets
    .data!.filter((b) => cats.some((c) => c.id === b.categoryId))
    .reduce((a, b) => a + budgetLimit(b, basis), 0)

  async function renameCategory(c: Category, next: string) {
    await updateCategory(c.id, { name: next })
    setNote(`Renamed to ${next}.`)
  }

  async function deleteCategory(c: Category) {
    // Its budget for this month goes too, so the planned total stays right. Past entries keep the name.
    const b = budgets.data!.find((x) => x.categoryId === c.id)
    if (b) await deleteBudget(b.id)
    await updateCategory(c.id, { archived: true })
    setNote(`Deleted ${c.name}. Past entries keep the name.`)
  }

  /** Returns a sentence to show when the name cannot be used, or null once it is saved. */
  async function newCategory(raw: string): Promise<string | null> {
    const clean = cleanCategoryName(raw)
    // A name that belongs to a deleted category brings that category back, with its colour and old entries.
    const deleted = categories.data!.find(
      (c) => c.archived && c.name.toLowerCase() === clean.toLowerCase(),
    )
    const others = deleted ? categories.data!.filter((c) => c.id !== deleted.id) : categories.data!
    const problem = categoryNameProblem(raw, others)
    if (problem) return problem
    if (deleted) await updateCategory(deleted.id, { archived: false })
    else await addCategory(raw)
    setNote(deleted ? `Brought ${deleted.name} back.` : `Added ${clean}.`)
    return null
  }

  async function copyLastMonth() {
    for (const b of prevBudgets.data!.filter((x) => cats.some((c) => c.id === x.categoryId))) {
      await upsertBudget({
        month,
        categoryId: b.categoryId,
        limitPaise: b.limitPaise,
        percent: b.percent,
        rollover: b.rollover,
      })
    }
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <h1 className="text-[34px] font-bold leading-tight tracking-tight">Budgets</h1>

      <Card className="grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>How do you want to budget?</CardTitle>
            <p className="mt-1 max-w-md text-[13px] text-ink-2">
              Fixed amounts suit steady income. Percentages follow your income, which helps when it
              changes month to month.
            </p>
          </div>
          <div className="w-60">
            <Segmented
              label="Budget style"
              value={s.budgetMode}
              onChange={(v) => void updateSettings({ budgetMode: v })}
              options={[
                { value: 'fixed', label: 'Fixed amounts' },
                { value: 'percent', label: '% of income' },
              ]}
            />
          </div>
        </div>
        {s.budgetMode === 'percent' &&
          !(monthRow.data!.expectedIncomePaise ?? s.typicalIncomePaise) && (
            <p role="status" className="text-[13px] text-ink-2">
              Percentages need an income to work from. Add your typical income in Settings, or an
              expected income for this month.
            </p>
          )}
      </Card>

      <Card>
        <div className="flex items-baseline justify-between">
          <CardTitle>This month</CardTitle>
          <span className="tabular text-[13px] text-ink-2">Planned total {formatINR(total)}</span>
        </div>
        {budgets.data!.length === 0 && prevBudgets.data!.length > 0 && (
          <div className="my-3 flex items-center justify-between gap-3 rounded-ctl border border-ring bg-plane px-3 py-2.5 text-[13px]">
            <span>You had budgets last month.</span>
            <Button variant="secondary" onClick={() => void copyLastMonth()}>
              Copy them
            </Button>
          </div>
        )}
        <ul className="mt-2">
          {cats.map((c) => (
            <BudgetRow
              key={c.id + s.budgetMode}
              category={c}
              mode={s.budgetMode}
              budget={budgets.data!.find((b) => b.categoryId === c.id)}
              basis={basis}
              onSave={(v) =>
                upsertBudget({
                  month,
                  categoryId: c.id,
                  limitPaise: v.limitPaise,
                  percent: v.percent,
                  rollover: v.rollover,
                })
              }
              onClear={(id) => deleteBudget(id)}
              all={categories.data!}
              onRename={(next) => renameCategory(c, next)}
              onDelete={() => deleteCategory(c)}
            />
          ))}
        </ul>
        <AddCategory onAdd={newCategory} />
        {note && (
          <p role="status" className="mt-2 text-xs text-ink-2">
            {note}
          </p>
        )}
      </Card>

      <BillsCard bills={bills.data!} categories={cats} />
      <GoalsCard setAsidePaise={s.setAsideMonthlyPaise} />
    </div>
  )
}

function BudgetRow({
  category,
  mode,
  budget,
  basis,
  onSave,
  onClear,
  all,
  onRename,
  onDelete,
}: {
  category: Category
  mode: 'fixed' | 'percent'
  budget: Budget | undefined
  basis: number
  onSave: (v: {
    limitPaise: number | null
    percent: number | null
    rollover: boolean
  }) => Promise<unknown>
  onClear: (id: string) => Promise<unknown>
  all: Category[]
  onRename: (name: string) => Promise<void>
  onDelete: () => Promise<void>
}) {
  const initial =
    mode === 'fixed'
      ? budget?.limitPaise != null
        ? String(budget.limitPaise / 100)
        : ''
      : budget?.percent != null
        ? String(budget.percent)
        : ''
  const [value, setValue] = useState(initial)
  const [state, setState] = useState<'view' | 'rename' | 'confirm'>('view')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const num = value.trim() === '' ? null : mode === 'fixed' ? parseRupees(value) : Number(value)
  const invalid =
    value.trim() !== '' && (num === null || !(num > 0) || (mode === 'percent' && num > 100))

  async function commit() {
    if (invalid) return
    if (num === null) {
      if (budget) await onClear(budget.id)
      return
    }
    await onSave({
      limitPaise: mode === 'fixed' ? rupeesToPaise(num) : null,
      percent: mode === 'percent' ? num : null,
      rollover: budget?.rollover ?? false,
    })
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setFailed(false)
    try {
      await fn()
      setState('view')
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  if (state === 'rename') {
    return (
      <li className="border-b border-grid py-3 last:border-0">
        <RenameRow
          category={category}
          all={all}
          busy={busy}
          failed={failed}
          onCancel={() => {
            setState('view')
            setFailed(false)
          }}
          onSave={(next) => run(() => onRename(next))}
        />
      </li>
    )
  }

  if (state === 'confirm') {
    return (
      <li className="flex flex-wrap items-center justify-between gap-2 border-b border-grid py-3 last:border-0">
        <span className="text-[13.5px]">
          Delete <b className="font-semibold">{category.name}</b>? Past entries keep the name.
        </span>
        <span className="flex items-center gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => void run(onDelete)}>
            Delete
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setState('view')
              setFailed(false)
            }}
          >
            Cancel
          </Button>
        </span>
        {failed && (
          <p role="alert" className="basis-full text-xs font-medium text-bad">
            That did not save. Check your connection and try again.
          </p>
        )}
      </li>
    )
  }

  return (
    <li className="grid grid-cols-[1fr_auto_auto] items-center gap-x-2 border-b border-grid py-3 last:border-0 sm:grid-cols-[1fr_140px_150px_auto]">
      <span className="col-start-1 row-start-1 flex items-center gap-2 text-[13.5px] font-medium">
        <span
          className="inline-block size-[9px] rounded-[3px]"
          style={{ background: catColor(category.slot) }}
        />
        {category.name}
      </span>
      <label className="sr-only" htmlFor={`b-${category.id}`}>
        {category.name} budget {mode === 'fixed' ? 'in rupees' : 'as a percent of income'}
      </label>
      <input
        id={`b-${category.id}`}
        inputMode="decimal"
        className={`${field} col-start-2 row-start-1 w-full`}
        placeholder={mode === 'fixed' ? '₹ amount' : '% of income'}
        value={value}
        aria-invalid={invalid}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => void commit()}
      />
      <span className="col-span-3 row-start-2 mt-1 flex min-h-5 items-center justify-end gap-3 text-xs text-ink-2 sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:mt-0">
        {mode === 'percent' && budget?.percent != null && (
          <span className="tabular">{formatINR(budgetLimit(budget, basis))}</span>
        )}
        {budget && (
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={budget.rollover}
              onChange={(e) =>
                void onSave({
                  limitPaise: budget.limitPaise,
                  percent: budget.percent,
                  rollover: e.target.checked,
                })
              }
            />
            Roll over
          </label>
        )}
      </span>
      <span className="col-start-3 row-start-1 sm:col-start-4">
        <RowMenu
          label={`Options for ${category.name}`}
          items={[
            { label: 'Rename', onSelect: () => setState('rename') },
            { label: 'Delete', onSelect: () => setState('confirm'), danger: true },
          ]}
        />
      </span>
      {invalid && (
        <p role="alert" className="col-span-full pt-1 text-xs">
          {mode === 'percent' ? 'Enter a percentage from 1 to 100.' : 'Enter an amount in rupees.'}
        </p>
      )}
    </li>
  )
}

/** A three dot button that opens a short list of actions. Escape or a click elsewhere closes it. */
function RowMenu({
  label,
  items,
}: {
  label: string
  items: { label: string; onSelect: () => void; danger?: boolean }[]
}) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    wrap.current?.querySelector<HTMLButtonElement>('[role=menuitem]')?.focus()
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={wrap} className="relative">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex size-9 items-center justify-center rounded-ctl text-ink-2 hover:bg-hover"
      >
        <DotsThreeVertical size={20} weight="bold" aria-hidden />
      </button>
      {open && (
        <ul
          role="menu"
          aria-label={label}
          className="glass-menu absolute right-0 top-full z-20 mt-1.5 min-w-40 rounded-[14px] p-1"
        >
          {items.map((it, i) => (
            <li
              key={it.label}
              role="none"
              className={i > 0 ? 'mt-0.5 border-t border-grid pt-0.5' : ''}
            >
              <button
                type="button"
                role="menuitem"
                className={`block w-full rounded-[10px] px-3 py-2 text-left text-[14px] font-medium ${it.danger ? 'text-bad' : ''}`}
                onClick={() => {
                  setOpen(false)
                  it.onSelect()
                }}
              >
                {it.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Add category" at the foot of the list. It opens a one-line form, and closes again once saved. */
function AddCategory({ onAdd }: { onAdd: (name: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const problem = await onAdd(name)
      if (problem) setError(problem)
      else {
        setName('')
        setOpen(false)
      }
    } catch {
      setError('That did not save. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!open) {
    return (
      <div className="mt-3 border-t border-grid pt-3">
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Add category
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} noValidate className="mt-3 grid gap-1.5 border-t border-grid pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="new-category" className="sr-only">
          New category name
        </label>
        <input
          id="new-category"
          className={`${field} min-w-[180px] flex-1`}
          placeholder="New category name"
          maxLength={MAX_CATEGORY_NAME + 10}
          value={name}
          autoFocus
          aria-invalid={!!error}
          aria-describedby={error ? 'new-category-error' : undefined}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
          }}
        />
        <Button type="submit" disabled={busy}>
          Add
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(false)
            setError(null)
            setName('')
          }}
        >
          Cancel
        </Button>
      </div>
      {error && (
        <p id="new-category-error" role="alert" className="text-xs font-medium text-bad">
          {error}
        </p>
      )}
    </form>
  )
}

function BillsCard({ bills, categories }: { bills: BillRow[]; categories: Category[] }) {
  const { addBill, updateBill, deleteBill } = useActions()
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [day, setDay] = useState('')
  const [every, setEvery] = useState(1)
  const [month, setMonth] = useState(() => new Date().getMonth() + 1)
  const reserve =
    Math.round(
      bills
        .filter((b) => b.active && b.everyMonths > 1)
        .reduce((a, b) => a + b.amountPaise / b.everyMonths, 0) / 100,
    ) * 100
  const amountVal = parseRupees(amount)
  const dayVal = Number(day)
  const ok =
    name.trim().length > 0 && !!amountVal && Number.isInteger(dayVal) && dayVal >= 1 && dayVal <= 31

  async function add() {
    if (!ok || !amountVal) return
    await addBill({
      name: name.trim(),
      amountPaise: rupeesToPaise(amountVal),
      dueDay: dayVal,
      everyMonths: every,
      dueMonth: every > 1 ? month : null,
      categoryId: categories.find((c) => c.name === 'Bills')?.id ?? null,
      active: true,
    })
    setName('')
    setAmount('')
    setDay('')
  }

  return (
    <Card>
      <CardTitle>Bills</CardTitle>
      <p className="mt-1 text-[13px] text-ink-2">
        Regular payments, like rent or internet, or ones that come every few months, like insurance.
        Kept sets each bill aside in the month it falls due, until its due day, so your
        safe-to-spend number already accounts for it.
      </p>
      {reserve > 0 && (
        <p className="mt-2 text-[13px]">
          Yearly and quarterly bills come to about <b>{formatINR(reserve)}</b> a month. Put that
          amount aside each month, for example in Set aside each month in Settings, so they do not
          land all at once.
        </p>
      )}
      {bills.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="No bills yet"
            body="Add rent, internet, phone and anything else that comes round every month."
          />
        </div>
      ) : (
        <ul className="mt-2">
          {bills.map((b) => (
            <li
              key={b.id}
              className="flex items-center justify-between gap-3 border-b border-grid py-3 last:border-0"
            >
              <span className="min-w-0">
                <span
                  className={`block truncate text-[13.5px] font-medium ${b.active ? '' : 'text-ink-2 line-through'}`}
                >
                  {b.name}
                </span>
                <span className="text-xs text-ink-2">{repeatLabel(b)}</span>
              </span>
              <span className="flex items-center gap-2">
                <span className="tabular text-[13.5px] font-medium">
                  {formatINR(b.amountPaise)}
                </span>
                <Chip
                  selected={b.active}
                  onClick={() => void updateBill(b.id, { active: !b.active })}
                >
                  {b.active ? 'Active' : 'Paused'}
                </Chip>
                <Button
                  variant="ghost"
                  aria-label={`Delete ${b.name}`}
                  onClick={() => void deleteBill(b.id)}
                >
                  Delete
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        className="mt-4 grid gap-2 sm:grid-cols-[1fr_120px_90px]"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input
          aria-label="Bill name"
          className={field}
          placeholder="Name, e.g. Internet"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label="Bill amount"
          inputMode="decimal"
          className={field}
          placeholder="₹ amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <input
          aria-label="Due day of month"
          inputMode="numeric"
          className={field}
          placeholder="Due day"
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
        <select
          aria-label="How often"
          className={field}
          value={every}
          onChange={(e) => setEvery(Number(e.target.value))}
        >
          <option value={1}>Every month</option>
          <option value={3}>Every 3 months</option>
          <option value={6}>Every 6 months</option>
          <option value={12}>Every year</option>
        </select>
        {every > 1 && (
          <select
            aria-label="A month it falls in"
            className={field}
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {MONTH_NAMES.map((m, i) => (
              <option key={m} value={i + 1}>
                {every === 12 ? `In ${m}` : `One is in ${m}`}
              </option>
            ))}
          </select>
        )}
        <Button type="submit" disabled={!ok}>
          Add bill
        </Button>
      </form>
    </Card>
  )
}

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function repeatLabel(b: BillRow) {
  const day = `${b.dueDay}${ordinal(b.dueDay)}`
  if (b.everyMonths <= 1 || b.dueMonth === null) return `Due on the ${day} of each month`
  if (b.everyMonths === 12) return `Every year on ${day} ${MONTH_NAMES[b.dueMonth - 1]}`
  const months = Array.from(
    { length: 12 / b.everyMonths },
    (_, i) => ((b.dueMonth! - 1 + i * b.everyMonths) % 12) + 1,
  ).sort((a, c) => a - c)
  return `Every ${b.everyMonths} months, on the ${day} of ${months.map((m) => MONTH_NAMES[m - 1]).join(', ')}`
}

function ordinal(n: number) {
  const v = n % 100
  if (v >= 11 && v <= 13) return 'th'
  return ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'
}

function RenameRow({
  category,
  all,
  busy,
  failed,
  onSave,
  onCancel,
}: {
  category: Category
  all: Category[]
  busy: boolean
  failed: boolean
  onSave: (name: string) => Promise<void>
  onCancel: () => void
}) {
  const [value, setValue] = useState(category.name)
  const [problem, setProblem] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const p = categoryNameProblem(value, all, category.id)
    if (p) {
      setProblem(p)
      return
    }
    if (cleanCategoryName(value) === category.name) {
      onCancel()
      return
    }
    await onSave(cleanCategoryName(value))
  }

  return (
    <form onSubmit={submit} className="grid gap-1.5" noValidate>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`rename-${category.id}`} className="sr-only">
          New name for {category.name}
        </label>
        <input
          id={`rename-${category.id}`}
          className={`${field} min-w-[180px] flex-1`}
          value={value}
          maxLength={MAX_CATEGORY_NAME + 10}
          autoFocus
          aria-invalid={!!problem}
          onChange={(e) => {
            setValue(e.target.value)
            setProblem(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onCancel()
          }}
        />
        <Button type="submit" disabled={busy}>
          Save
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
      {problem && (
        <p role="alert" className="text-xs font-medium text-bad">
          {problem}
        </p>
      )}
      {failed && !problem && (
        <p role="alert" className="text-xs font-medium text-bad">
          That did not save. Check your connection and try again.
        </p>
      )}
    </form>
  )
}
