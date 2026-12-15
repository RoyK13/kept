import { useState } from 'react'
import { useActions } from '@/data/hooks'
import { rupeesToPaise } from '@/lib/finance/money'
import { parseRupees } from '@/lib/format'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Chip } from '@/components/ui/Chip'
import { Wordmark } from '@/components/brand/Wordmark'

/** Two skippable questions. Both can be changed later in Settings. */
export function Onboarding() {
  const { updateSettings } = useActions()
  const [varies, setVaries] = useState(false)
  const [income, setIncome] = useState('')
  const [savings, setSavings] = useState('')
  const [busy, setBusy] = useState(false)

  const incomeVal = parseRupees(income)
  const savingsVal = parseRupees(savings)

  async function finish(skip: boolean) {
    setBusy(true)
    await updateSettings(
      skip
        ? { onboarded: true }
        : {
            onboarded: true,
            incomePattern: varies ? 'irregular' : 'fixed',
            typicalIncomePaise: !varies && incomeVal ? rupeesToPaise(incomeVal) : null,
            savingsPaise: savingsVal ? rupeesToPaise(savingsVal) : 0,
            savingsUpdatedOn: savingsVal ? new Date().toISOString().slice(0, 10) : null,
          },
    )
  }

  return (
    <div className="mx-auto grid min-h-dvh max-w-lg content-center gap-4 px-5 py-10">
      <Wordmark className="text-[22px]" />
      <h1 className="text-3xl font-semibold tracking-tight">Two quick questions</h1>
      <p className="text-ink-2">Rough numbers are fine. You can skip both and change them later.</p>

      <Card className="grid gap-5">
        <div className="grid gap-2">
          <label htmlFor="income" className="text-[13px] font-medium">
            About how much do you earn in a typical month?
          </label>
          <div className="flex items-center gap-2">
            <input
              id="income"
              inputMode="decimal"
              placeholder="₹ 35,000"
              disabled={varies}
              value={income}
              onChange={(e) => setIncome(e.target.value)}
              className="h-10 flex-1 rounded-ctl border border-ctl bg-surface px-3 text-sm disabled:opacity-50"
            />
            <Chip selected={varies} onClick={() => setVaries(!varies)}>
              It varies
            </Chip>
          </div>
        </div>

        <div className="grid gap-2">
          <label htmlFor="savings" className="text-[13px] font-medium">
            About how much do you have saved?
          </label>
          <input
            id="savings"
            inputMode="decimal"
            placeholder="₹ 80,000"
            value={savings}
            onChange={(e) => setSavings(e.target.value)}
            className="h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm"
          />
          <p className="text-xs text-ink-2">
            Used to show how many months your savings would cover.
          </p>
        </div>
      </Card>

      <div className="flex gap-3">
        <Button disabled={busy} onClick={() => finish(false)}>
          Continue
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => finish(true)}>
          Skip for now
        </Button>
      </div>
    </div>
  )
}
