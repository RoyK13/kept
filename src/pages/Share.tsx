import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { CaretLeft } from '@phosphor-icons/react'
import { useStore } from '@/data/AppData'
import { useCategories, useInvalidate, useMerchantRules } from '@/data/hooks'
import { guessCategory, merchantKey } from '@/lib/parse/quickAdd'
import { isDuplicate } from '@/lib/parse/statement'
import { parseSharedPayment } from '@/lib/parse/sharedPayment'
import { resolveCategory } from '@/features/add/useSaveEntry'
import { formatINR, rupeesToPaise } from '@/lib/finance/money'
import { parseRupees } from '@/lib/format'
import { useToday } from '@/lib/useToday'
import { Button } from '@/components/ui/Button'
import { Card, CardTitle } from '@/components/ui/Card'
import { Chip } from '@/components/ui/Chip'
import { useToast } from '@/components/ui/Toast'

const field = 'h-10 w-full rounded-ctl border border-ctl bg-surface px-3 text-sm'

/** Opened when a UPI app shares a payment to Kept, or by pasting the message here. */
export default function Share() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const store = useStore()
  const toast = useToast()
  const today = useToday()
  const invalidate = useInvalidate()
  const categories = useCategories().data ?? []
  const rules = useMerchantRules().data ?? []

  const shared = [params.get('title'), params.get('text'), params.get('url')]
    .filter(Boolean)
    .join('\n')
  const [text, setText] = useState(shared)
  const parsed = useMemo(() => parseSharedPayment(text), [text])

  const [amount, setAmount] = useState('')
  const [payee, setPayee] = useState('')
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [date, setDate] = useState(today)
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [source, setSource] = useState<'rule' | 'learned' | 'user' | null>(null)
  const [dup, setDup] = useState(false)
  const [allowDup, setAllowDup] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Fill the form whenever the message changes.
  useEffect(() => {
    if (!parsed.ok) return
    setAmount(String(parsed.amountPaise / 100))
    setPayee(parsed.payee)
    setKind(parsed.kind)
    setDate(parsed.occurredOn ?? today)
    setAllowDup(false)
  }, [parsed, today])

  // Pick a category from the payee, using anything Kept has learned.
  useEffect(() => {
    const learned = Object.fromEntries(rules.map((r) => [r.merchantKey, r.categoryId]))
    const g = payee ? guessCategory(payee, learned) : null
    setCategoryId(g ? resolveCategory(g.categoryHint, categories) : null)
    setSource(g?.categorySource ?? null)
  }, [payee, rules, categories])

  const amountNum = parseRupees(amount)
  const valid = amountNum !== null && amountNum > 0

  // Warn if this payment is already in Kept.
  useEffect(() => {
    let live = true
    if (!valid || !date) return
    void store
      .listTransactions({ from: date, to: date })
      .then((existing) => {
        if (!live) return
        setDup(
          isDuplicate(
            {
              kind,
              amountPaise: rupeesToPaise(amountNum),
              occurredOn: date,
              upiRef: parsed.ok ? parsed.upiRef : null,
            },
            existing,
          ),
        )
      })
      // Offline there is nothing to compare with, so there is no warning.
      .catch(() => {})
    return () => {
      live = false
    }
  }, [store, valid, amountNum, date, kind, parsed])

  async function save() {
    if (!valid || busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await store.addTransaction({
        kind,
        amountPaise: rupeesToPaise(amountNum),
        occurredOn: date,
        payee: payee.trim() || null,
        note: null,
        categoryId: kind === 'expense' ? categoryId : null,
        categorySource: kind === 'expense' && categoryId ? (source ?? 'user') : null,
        confidence: null,
        source: 'share',
        upiRef: parsed.ok ? parsed.upiRef : null,
        status: 'completed',
      })
      if (kind === 'expense' && categoryId && source === 'user' && payee.trim()) {
        const key = merchantKey(payee)
        if (key) await store.upsertMerchantRule({ merchantKey: key, categoryId })
      }
      await invalidate()
      toast.show(
        `Added ${formatINR(rupeesToPaise(amountNum))}${payee ? ` for ${payee}` : ''}`,
        () => {
          void store.deleteTransaction(saved.id).then(() => invalidate())
        },
      )
      nav('/', { replace: true })
    } catch {
      setError('Could not save. Nothing was added, so you can try again.')
      setBusy(false)
    }
  }

  const active = categories.filter((c) => !c.archived)

  return (
    <div className="mx-auto grid max-w-md gap-4">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => nav('/')}
          aria-label="Back"
          className="grid size-9 place-items-center rounded-ctl border border-ring bg-surface"
        >
          <CaretLeft size={16} />
        </button>
        <h1 className="text-[22px] font-semibold tracking-tight">Add a UPI payment</h1>
      </div>

      <Card className="grid gap-3">
        <CardTitle>Payment message</CardTitle>
        <p className="-mt-1 text-[13px] text-ink-2">
          Share a payment from your UPI app to Kept, or paste the message here. Kept reads it on
          this device and shows it below before anything is saved.
        </p>
        <textarea
          aria-label="Payment message"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paid ₹250 to Chai Point on 14 Dec 2026"
          className="w-full rounded-ctl border border-ctl bg-surface p-3 text-sm"
        />
        {!parsed.ok && text.trim() && (
          <p role="status" className="text-[13px] text-ink-2">
            {parsed.reason}
          </p>
        )}
      </Card>

      {parsed.ok && (
        <Card className="grid gap-3">
          <CardTitle>Check and add</CardTitle>
          <div className="flex gap-1.5">
            <Chip selected={kind === 'expense'} onClick={() => setKind('expense')}>
              Expense
            </Chip>
            <Chip selected={kind === 'income'} onClick={() => setKind('income')}>
              Income
            </Chip>
          </div>
          {parsed.uncertain && (
            <p className="text-[13px] text-ink-2">
              The message did not say if money went out or came in. Check this one.
            </p>
          )}
          <label className="grid gap-1 text-[13px] font-medium">
            Amount
            <input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={field}
            />
          </label>
          <label className="grid gap-1 text-[13px] font-medium">
            {kind === 'income' ? 'From' : 'Paid to'}
            <input
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
              className={field}
              placeholder="Optional"
            />
          </label>
          {kind === 'expense' && (
            <label className="grid gap-1 text-[13px] font-medium">
              Category
              <select
                value={categoryId ?? ''}
                onChange={(e) => {
                  setCategoryId(e.target.value || null)
                  setSource(e.target.value ? 'user' : null)
                }}
                className={field}
              >
                <option value="">Needs a category</option>
                {active.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-1 text-[13px] font-medium">
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={field}
            />
          </label>

          {dup && !allowDup && (
            <p role="status" className="text-[13px]">
              This looks like it is already in Kept.{' '}
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => setAllowDup(true)}
              >
                Add it anyway
              </button>
            </p>
          )}
          {error && (
            <p role="alert" className="text-[13px] text-bad">
              {error}
            </p>
          )}
          <Button onClick={() => void save()} disabled={busy || !valid || (dup && !allowDup)}>
            {busy ? 'Adding…' : `Add ${valid ? formatINR(rupeesToPaise(amountNum)) : ''}`.trim()}
          </Button>
        </Card>
      )}
    </div>
  )
}
