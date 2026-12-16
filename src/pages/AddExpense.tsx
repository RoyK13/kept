import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Backspace, CaretLeft } from '@phosphor-icons/react'
import { addDays, type ISODate } from '@/lib/finance/dates'
import { rupeesToPaise, formatINR } from '@/lib/finance/money'
import { parseQuickAdd } from '@/lib/parse/quickAdd'
import { dayLabel } from '@/lib/format'
import { useToday } from '@/lib/useToday'
import { Chip } from '@/components/ui/Chip'
import { Button } from '@/components/ui/Button'
import { resolveCategory, useSaveEntry } from '@/features/add/useSaveEntry'
import { afterSaveBeat } from '@/lib/motion'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const

/** Phone quick add: the keypad is open first, the last category is remembered, one Save button. */
export default function AddExpense() {
  const nav = useNavigate()
  const today = useToday()
  const { save, categories, learned } = useSaveEntry()

  const [amount, setAmount] = useState('')
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [date, setDate] = useState<ISODate>(today)
  const [categoryId, setCategoryId] = useState<string | null>(() => localStorage.getItem('kept-last-category'))
  const [source, setSource] = useState<'user' | 'rule' | 'learned'>('user')
  const [payee, setPayee] = useState('')
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState(false)

  function press(k: (typeof KEYS)[number]) {
    setAmount((a) => {
      if (k === 'back') return a.slice(0, -1)
      if (k === '.') return a.includes('.') ? a : (a || '0') + '.'
      if (a.replace('.', '').length >= 9) return a
      if (a.includes('.') && a.split('.')[1].length >= 2) return a
      return a === '0' ? k : a + k
    })
  }

  function onTyped(v: string) {
    setTyped(v)
    const p = parseQuickAdd(v, today, learned)
    if (!p.ok) return
    setAmount(String(p.amountPaise / 100))
    setDate(p.occurredOn)
    setKind(p.kind)
    setPayee(p.description)
    const id = resolveCategory(p.categoryHint, categories)
    if (id) {
      setCategoryId(id)
      setSource(p.categorySource ?? 'rule')
    }
  }

  const amountNum = Number(amount)
  const valid = amountNum > 0
  const readAs = [payee || null, dayLabel(date, today).toLowerCase()].filter(Boolean).join(', ')

  async function onSave() {
    if (!valid || saving) return
    setSaving(true)
    if (categoryId) localStorage.setItem('kept-last-category', categoryId)
    try {
      await save({
        kind,
        amountPaise: rupeesToPaise(amountNum),
        occurredOn: date,
        categoryId: kind === 'expense' ? categoryId : null,
        payee: payee.trim() || null,
        categorySource: source,
        confidence: source === 'user' ? null : source === 'learned' ? 1 : 0.8,
      })
    } catch (e) {
      setSaving(false)
      throw e
    }
    setDone(true)
    await afterSaveBeat()
    nav('/')
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-3 pb-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => nav(-1)} aria-label="Back" className="grid size-9 place-items-center rounded-ctl border border-ring bg-surface">
          <CaretLeft size={16} />
        </button>
        <h1 className="text-[22px] font-semibold tracking-tight">{kind === 'expense' ? 'Add expense' : 'Add income'}</h1>
      </div>

      <input
        aria-label="Or type it, for example: lunch 280 yesterday"
        placeholder="Or type it: lunch 280 yesterday"
        value={typed}
        onChange={(e) => onTyped(e.target.value)}
        className="h-10 rounded-ctl border border-ctl bg-surface px-3 text-[13.5px]"
      />
      <Link to="/share" className="-mt-1 text-[13px] font-medium text-[var(--accent)]">
        Or paste a UPI payment message
      </Link>

      <div className="mt-1 text-[56px] font-semibold leading-none tracking-tighter" aria-live="polite" data-testid="amount">
        ₹{amount || '0'}
        <span className="ml-0.5 inline-block h-11 w-0.5 translate-y-1.5 bg-ink" aria-hidden />
      </div>
      <p className="text-xs text-ink-2">{valid ? `Read as: ${formatINR(rupeesToPaise(amountNum))}, ${readAs}` : 'Type an amount'}</p>

      <div className="flex gap-1.5">
        <Chip selected={kind === 'expense'} onClick={() => setKind('expense')}>Expense</Chip>
        <Chip selected={kind === 'income'} onClick={() => setKind('income')}>Income</Chip>
      </div>

      {kind === 'expense' && (
        <div>
          <p className="mb-1.5 text-[11.5px] font-medium text-ink-2">Category</p>
          <div className="flex flex-wrap gap-1.5">
            {categories.filter((c) => !c.archived).map((c) => (
              <Chip key={c.id} selected={categoryId === c.id} onClick={() => { setCategoryId(c.id); setSource('user') }}>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="mb-1.5 text-[11.5px] font-medium text-ink-2">Date</p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip selected={date === today} onClick={() => setDate(today)}>Today</Chip>
          <Chip selected={date === addDays(today, -1)} onClick={() => setDate(addDays(today, -1))}>Yesterday</Chip>
          <label className="rounded-[10px] border border-ctl bg-surface px-3 py-1.5 text-[12.5px] font-medium">
            <span className="sr-only">Pick a date</span>
            <input type="date" max={today} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="bg-transparent text-[12.5px]" />
          </label>
        </div>
      </div>

      <input
        aria-label="What was it for (optional)"
        placeholder="What was it for? (optional)"
        value={payee}
        onChange={(e) => setPayee(e.target.value)}
        maxLength={200}
        className="h-10 rounded-ctl border border-ctl bg-surface px-3 text-[13.5px]"
      />

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Amount keypad">
        {KEYS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => press(k)}
            aria-label={k === 'back' ? 'Delete' : k === '.' ? 'Decimal point' : k}
            className="grid h-12 place-items-center rounded-ctl border border-ring bg-surface text-xl font-medium active:scale-[0.98]"
          >
            {k === 'back' ? <Backspace size={22} /> : k}
          </button>
        ))}
      </div>

      <Button block disabled={!valid || saving} done={done} onClick={onSave} className="h-12 text-[15px]">
        Save
      </Button>
    </div>
  )
}
