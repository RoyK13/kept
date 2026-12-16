import { useState } from 'react'
import { useActions } from '@/data/hooks'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { formatINR, rupeesToPaise } from '@/lib/finance/money'
import { parseRupees } from '@/lib/format'
import { useToast } from '@/components/ui/Toast'
import type { ISODate } from '@/lib/finance/dates'
import type { MonthRow, Settings } from '@/data/types'
import { afterSaveBeat } from '@/lib/motion'

const field = 'h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm'
const asText = (p: number | null) => (p ? String(p / 100) : '')

/** Monthly money (carried over, expected income, income received) and the savings number, in one place. */
export function MoneyDialog({
  open,
  onClose,
  month,
  row,
  settings,
  today,
}: {
  open: boolean
  onClose: () => void
  month: ISODate
  row: MonthRow
  settings: Settings
  today: ISODate
}) {
  const { upsertMonth, updateSettings, addTransaction } = useActions()
  const toast = useToast()
  const [carried, setCarried] = useState(
    row.carriedOverPaise ? String(row.carriedOverPaise / 100) : '',
  )
  const [expected, setExpected] = useState(asText(row.expectedIncomePaise))
  const [savings, setSavings] = useState(asText(settings.savingsPaise))
  const [incAmt, setIncAmt] = useState('')
  const [incFrom, setIncFrom] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  async function save() {
    setBusy(true)
    const c = carried.trim() === '' ? 0 : parseRupees(carried)
    const s = savings.trim() === '' ? 0 : parseRupees(savings)
    const e = expected.trim() === '' ? null : parseRupees(expected)
    try {
      await upsertMonth(month, {
        carriedOverPaise: rupeesToPaise(c ?? 0),
        expectedIncomePaise: e === null ? null : rupeesToPaise(e),
      })
      await updateSettings({ savingsPaise: rupeesToPaise(s ?? 0), savingsUpdatedOn: today })
    } finally {
      setBusy(false)
    }
    setSaved(true)
    await afterSaveBeat()
    setSaved(false)
    onClose()
  }

  async function addIncome() {
    const v = parseRupees(incAmt)
    if (!v) return
    setBusy(true)
    const saved = await addTransaction({
      kind: 'income',
      amountPaise: rupeesToPaise(v),
      occurredOn: today,
      payee: incFrom.trim() || null,
    }).finally(() => setBusy(false))
    setIncAmt('')
    setIncFrom('')
    toast.show(`Added income ${formatINR(saved.amountPaise)}`)
  }

  return (
    <Dialog open={open} onClose={onClose} title="This month's money">
      <div className="grid gap-4">
        <label className="grid gap-1.5 text-[13px] font-medium">
          Carried over from last month
          <input
            inputMode="decimal"
            className={field}
            placeholder="₹ 0"
            value={carried}
            onChange={(e) => setCarried(e.target.value)}
          />
          <span className="text-xs font-normal text-ink-2">
            What you had at the start of the month.
          </span>
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Income you expect this month (optional)
          <input
            inputMode="decimal"
            className={field}
            placeholder="₹ 35,000"
            value={expected}
            onChange={(e) => setExpected(e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Total savings
          <input
            inputMode="decimal"
            className={field}
            placeholder="₹ 80,000"
            value={savings}
            onChange={(e) => setSavings(e.target.value)}
          />
          <span className="text-xs font-normal text-ink-2">
            Used for your cushion. Update it whenever it changes.
          </span>
        </label>

        <fieldset className="grid min-w-0 gap-2 rounded-ctl border border-ring p-3">
          <legend className="px-1 text-[13px] font-medium">Money came in today</legend>
          <div className="flex gap-2">
            <input
              aria-label="Income amount"
              inputMode="decimal"
              className={`${field} w-28`}
              placeholder="₹ amount"
              value={incAmt}
              onChange={(e) => setIncAmt(e.target.value)}
            />
            <input
              aria-label="Income from"
              className={`${field} min-w-0 flex-1`}
              placeholder="From (optional)"
              value={incFrom}
              onChange={(e) => setIncFrom(e.target.value)}
              maxLength={80}
            />
          </div>
          <Button variant="secondary" disabled={busy || !parseRupees(incAmt)} onClick={addIncome}>
            Add income
          </Button>
        </fieldset>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || saved} done={saved} onClick={save}>
            Save
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
