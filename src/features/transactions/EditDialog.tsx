import { useState } from 'react'
import { useActions } from '@/data/hooks'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { useToast } from '@/components/ui/Toast'
import { rupeesToPaise } from '@/lib/finance/money'
import { parseRupees } from '@/lib/format'
import { merchantKey } from '@/lib/parse/quickAdd'
import type { Category, Transaction } from '@/data/types'
import { afterSaveBeat } from '@/lib/motion'

const field = 'h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm'

export function EditDialog({
  txn,
  categories,
  today,
  onClose,
}: {
  txn: Transaction | null
  categories: Category[]
  today: string
  onClose: () => void
}) {
  return (
    <Dialog open={!!txn} onClose={onClose} title="Edit transaction">
      {txn && (
        <Form key={txn.id} txn={txn} categories={categories} today={today} onClose={onClose} />
      )}
    </Dialog>
  )
}

function Form({
  txn,
  categories,
  today,
  onClose,
}: {
  txn: Transaction
  categories: Category[]
  today: string
  onClose: () => void
}) {
  const { updateTransaction, deleteTransaction, restoreTransaction, rememberMerchant } =
    useActions()
  const toast = useToast()
  const [amount, setAmount] = useState(String(txn.amountPaise / 100))
  const [date, setDate] = useState(txn.occurredOn)
  const [categoryId, setCategoryId] = useState(txn.categoryId)
  const [payee, setPayee] = useState(txn.payee ?? '')
  const [note, setNote] = useState(txn.note ?? '')
  const [excluded, setExcluded] = useState(txn.status === 'excluded')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const amountVal = parseRupees(amount)

  async function save() {
    if (!amountVal) return
    setBusy(true)
    setFailed(false)
    const catChanged = categoryId !== txn.categoryId
    // Only the 'not counted' choice is changed here. Pending, failed and reversed entries keep their state.
    const status = excluded ? 'excluded' : txn.status === 'excluded' ? 'completed' : txn.status
    try {
      await updateTransaction(txn.id, {
        amountPaise: rupeesToPaise(amountVal),
        occurredOn: date,
        categoryId,
        payee: payee.trim() || null,
        note: note.trim() || null,
        ...(catChanged ? { categorySource: 'user' as const, confidence: null } : {}),
        status,
      })
      if (catChanged && categoryId && payee.trim())
        await rememberMerchant(merchantKey(payee), categoryId)
    } catch {
      setBusy(false)
      setFailed(true)
      return
    }
    setBusy(false)
    setSaved(true)
    await afterSaveBeat()
    onClose()
  }

  async function remove() {
    setBusy(true)
    await deleteTransaction(txn.id)
    setBusy(false)
    onClose()
    toast.show('Transaction deleted', () => void restoreTransaction(txn))
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-[1fr_1fr] gap-3">
        <label className="grid gap-1.5 text-[13px] font-medium">
          Amount (₹)
          <input
            inputMode="decimal"
            className={field}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-invalid={!amountVal}
          />
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Date
          <input
            type="date"
            max={today}
            className={field}
            value={date}
            onChange={(e) => e.target.value && setDate(e.target.value)}
          />
        </label>
      </div>
      <label className="grid gap-1.5 text-[13px] font-medium">
        Payee or description
        <input
          className={field}
          value={payee}
          maxLength={200}
          onChange={(e) => setPayee(e.target.value)}
        />
      </label>
      {txn.kind === 'expense' && (
        <div>
          <p className="mb-1.5 text-[13px] font-medium">Category</p>
          <div className="flex flex-wrap gap-1.5">
            {categories
              .filter((c) => !c.archived || c.id === txn.categoryId)
              .map((c) => (
                <Chip key={c.id} selected={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
                  {c.name}
                </Chip>
              ))}
          </div>
        </div>
      )}
      <label className="grid gap-1.5 text-[13px] font-medium">
        Note
        <input
          className={field}
          value={note}
          maxLength={500}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <label className="flex items-start gap-2.5 rounded-ctl border border-ring p-3 text-[13px]">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={excluded}
          onChange={(e) => setExcluded(e.target.checked)}
        />
        <span>
          <span className="block font-medium">Do not count this</span>
          <span className="text-ink-2">
            For a credit card bill payment or a transfer between your own accounts. The money is
            already counted elsewhere, so counting it again would double it.
          </span>
        </span>
      </label>
      {failed && (
        <p role="alert" className="text-[13px] font-medium text-bad">
          That did not save. If you just turned on Do not count this, the database may still need
          the update from supabase/transactions_excluded.sql.
        </p>
      )}
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" disabled={busy} onClick={remove}>
          Delete
        </Button>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || saved || !amountVal} done={saved} onClick={save}>
            Save
          </Button>
        </div>
      </div>
    </div>
  )
}
