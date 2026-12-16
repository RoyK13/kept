import { useState } from 'react'
import { useAppData, useStore } from '@/data/AppData'
import { useQueued } from '@/data/outbox'
import { useSettings, useActions } from '@/data/hooks'
import { useTheme } from '@/lib/useTheme'
import { useToday } from '@/lib/useToday'
import { rupeesToPaise } from '@/lib/finance/money'
import { parseRupees } from '@/lib/format'
import { download, transactionsToCsv } from '@/lib/export'
import { Button } from '@/components/ui/Button'
import { Card, CardTitle } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Segmented } from '@/components/ui/Segmented'
import { Skeleton } from '@/components/ui/Skeleton'
import { useToast } from '@/components/ui/Toast'
import type { Settings as SettingsT } from '@/data/types'
import { Link } from 'react-router'
import { StatementImport } from '@/features/import/StatementImport'

const field = 'h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm w-full'
const asText = (p: number | null) => (p ? String(p / 100) : '')

export default function Settings() {
  const settings = useSettings()
  if (!settings.isSuccess) {
    return (
      <div aria-busy="true" className="mx-auto grid max-w-3xl gap-4">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-64" />
      </div>
    )
  }
  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <h1 className="text-[34px] font-bold leading-tight tracking-tight">Settings</h1>
      <AppearanceCard />
      <MoneyCard settings={settings.data} />
      <StatementImport />
      <DataCard />
      <PrivacyCard />
    </div>
  )
}

function AppearanceCard() {
  const [pref, setPref] = useTheme()
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <CardTitle>Appearance</CardTitle>
        <p className="mt-1 text-[13px] text-ink-2">Auto follows your device.</p>
      </div>
      <div className="w-56">
        <Segmented
          label="Theme"
          value={pref}
          onChange={setPref}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'auto', label: 'Auto' },
          ]}
        />
      </div>
    </Card>
  )
}

function MoneyCard({ settings }: { settings: SettingsT }) {
  const { updateSettings } = useActions()
  const toast = useToast()
  const [pattern, setPattern] = useState(settings.incomePattern)
  const [typical, setTypical] = useState(asText(settings.typicalIncomePaise))
  const [savings, setSavings] = useState(asText(settings.savingsPaise))
  const [setAside, setSetAside] = useState(asText(settings.setAsideMonthlyPaise))
  const [cushion, setCushion] = useState(String(settings.cushionTargetMonths))
  const [tax, setTax] = useState(
    settings.taxSetAsidePercent ? String(settings.taxSetAsidePercent) : '',
  )
  const [error, setError] = useState<string | null>(null)

  async function save() {
    const money = (s: string) => (s.trim() === '' ? 0 : parseRupees(s))
    const t = money(typical),
      sv = money(savings),
      sa = money(setAside)
    const cm = Number(cushion)
    const taxPct = tax.trim() === '' ? 0 : Number(tax)
    if (t === null || sv === null || sa === null)
      return setError('Amounts should be numbers, like 45000.')
    if (!(cm >= 1 && cm <= 24)) return setError('Cushion target should be between 1 and 24 months.')
    if (!Number.isFinite(taxPct) || taxPct < 0 || taxPct > 60)
      return setError('Tax to set aside should be a percentage from 0 to 60.')
    setError(null)
    try {
      await updateSettings({
        incomePattern: pattern,
        typicalIncomePaise: t ? rupeesToPaise(t) : null,
        savingsPaise: rupeesToPaise(sv),
        setAsideMonthlyPaise: rupeesToPaise(sa),
        cushionTargetMonths: cm,
        // Only sent when changed, so saving other fields never depends on the tax column existing.
        ...(taxPct !== settings.taxSetAsidePercent ? { taxSetAsidePercent: taxPct } : {}),
      })
    } catch {
      return setError(
        'That did not save. If you changed the tax percentage, the database may still need the update from supabase/tax_set_aside.sql.',
      )
    }
    toast.show('Saved')
  }

  return (
    <Card>
      <CardTitle>Your money</CardTitle>
      <form
        className="mt-3 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div className="grid gap-1.5 text-[13px] font-medium">
          Income pattern
          <div className="w-60">
            <Segmented
              label="Income pattern"
              value={pattern}
              onChange={setPattern}
              options={[
                { value: 'fixed', label: 'Steady' },
                { value: 'irregular', label: 'It varies' },
              ]}
            />
          </div>
        </div>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Typical monthly income
          <input
            inputMode="decimal"
            className={field}
            placeholder="₹ 0"
            value={typical}
            onChange={(e) => setTypical(e.target.value)}
          />
          <span className="text-xs font-normal text-ink-2">
            Used for percentage budgets and the cushion. A rough figure is fine.
          </span>
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Savings right now
          <input
            inputMode="decimal"
            className={field}
            placeholder="₹ 0"
            value={savings}
            onChange={(e) => setSavings(e.target.value)}
          />
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Set aside each month
          <input
            inputMode="decimal"
            className={field}
            placeholder="₹ 0"
            value={setAside}
            onChange={(e) => setSetAside(e.target.value)}
          />
          <span className="text-xs font-normal text-ink-2">
            Taken off your safe-to-spend before anything else.
          </span>
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Tax to set aside (% of each income)
          <input
            inputMode="decimal"
            className={field}
            placeholder="0"
            value={tax}
            onChange={(e) => setTax(e.target.value)}
          />
          <span className="text-xs font-normal text-ink-2">
            Held back from your safe-to-spend as income arrives. Kept does not move the money: keep
            it in a separate account. Advance tax is usually due on 15 June, 15 September, 15
            December and 15 March, but check your rate and dates with a tax professional.
          </span>
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Cushion target (months of spending)
          <input
            inputMode="numeric"
            className={field}
            value={cushion}
            onChange={(e) => setCushion(e.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="text-[13px]">
            {error}
          </p>
        )}
        <div>
          <Button type="submit">Save changes</Button>
        </div>
      </form>
    </Card>
  )
}

function DataCard() {
  const { mode, signOut } = useAppData()
  const store = useStore()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const stamp = useToday()
  const { storeKey } = useAppData()
  const unsent = useQueued(storeKey.startsWith('user:') ? storeKey.slice(5) : null).length
  const [leaving, setLeaving] = useState(false)

  /** Export reads a fresh, complete copy from the server, so it needs a connection. */
  async function exportFile(make: () => Promise<void>) {
    if (mode !== 'demo' && !navigator.onLine) {
      toast.show('Exporting needs an internet connection.')
      return
    }
    try {
      await make()
    } catch {
      toast.show('Could not export. Check your connection and try again.')
    }
  }

  const exportJson = () =>
    exportFile(async () => {
      download(
        `kept-export-${stamp}.json`,
        'application/json',
        JSON.stringify(await store.exportAll(), null, 2),
      )
      toast.show('Exported everything as JSON')
    })

  const exportCsv = () =>
    exportFile(async () => {
      download(
        `kept-transactions-${stamp}.csv`,
        'text/csv',
        transactionsToCsv(await store.exportAll()),
      )
      toast.show('Exported transactions as CSV')
    })

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await store.deleteAccount()
      await signOut()
    } catch {
      setError('Could not delete the account. Nothing was removed, so you can try again.')
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardTitle>Your data</CardTitle>
      <p className="mt-1 text-[13px] text-ink-2">
        It is yours. Take a copy any time, or remove it for good.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void exportJson()}>
          Export everything (JSON)
        </Button>
        <Button variant="secondary" onClick={() => void exportCsv()}>
          Export transactions (CSV)
        </Button>
        <Button variant="secondary" onClick={() => (unsent ? setLeaving(true) : void signOut())}>
          {mode === 'demo' ? 'Leave demo' : 'Sign out'}
        </Button>
      </div>
      {leaving && (
        <Dialog open={leaving} onClose={() => setLeaving(false)} title="Entries not synced yet">
          <p className="mb-4 text-[13.5px] text-ink-2">
            {unsent === 1 ? '1 entry has' : `${unsent} entries have`} not been sent. Signing out
            deletes
            {unsent === 1 ? ' it' : ' them'} from this device for good. To keep
            {unsent === 1 ? ' it' : ' them'}, cancel and connect to the internet first.
          </p>
          <div className="flex gap-2">
            <Button onClick={() => setLeaving(false)}>Cancel</Button>
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out and delete
            </Button>
          </div>
        </Dialog>
      )}
      <div className="mt-5 border-t border-grid pt-4">
        <h3 className="text-[13.5px] font-medium">Delete account</h3>
        <p className="mt-1 max-w-md text-[13px] text-ink-2">
          {mode === 'demo'
            ? 'You are in demo mode. Nothing here is saved to an account.'
            : 'Removes your account and every entry, budget and bill. This cannot be undone.'}
        </p>
        <div className="mt-3">
          <Button
            variant="secondary"
            onClick={() => {
              setTyped('')
              setError(null)
              setConfirming(true)
            }}
          >
            {mode === 'demo' ? 'Clear demo data' : 'Delete my account'}
          </Button>
        </div>
      </div>

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={mode === 'demo' ? 'Clear demo data?' : 'Delete your account?'}
      >
        <div className="grid gap-4">
          <p className="text-[13px] text-ink-2">
            {mode === 'demo'
              ? 'The sample data goes away and you return to the start.'
              : 'Everything is removed immediately. Consider exporting first.'}
          </p>
          {mode !== 'demo' && (
            <label className="grid gap-1.5 text-[13px] font-medium">
              Type DELETE to confirm
              <input
                className={field}
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                autoComplete="off"
              />
            </label>
          )}
          {error && (
            <p role="alert" className="text-[13px]">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              disabled={busy || (mode !== 'demo' && typed !== 'DELETE')}
              onClick={() => void remove()}
            >
              {busy ? 'Deleting…' : mode === 'demo' ? 'Clear' : 'Delete everything'}
            </Button>
          </div>
        </div>
      </Dialog>
    </Card>
  )
}

function PrivacyCard() {
  return (
    <Card>
      <CardTitle>Privacy, in plain words</CardTitle>
      <ul className="mt-2 grid max-w-xl list-disc gap-1.5 pl-5 text-[13px] text-ink-2">
        <li>
          Kept never asks for your bank login or card numbers, and it does not link to your bank.
        </li>
        <li>You type in what you spend. Nothing is read from your accounts.</li>
        <li>
          Your entries are only visible to your account. Other users cannot read or change them.
        </li>
        <li>Everything is free, with no ads and nothing sold.</li>
        <li>Export or delete all of it, whenever you like, from this page.</li>
      </ul>
      <p className="mt-3 flex gap-4 text-[13px]">
        <Link to="/privacy" className="underline underline-offset-2">
          Privacy policy
        </Link>
        <Link to="/terms" className="underline underline-offset-2">
          Terms
        </Link>
      </p>
    </Card>
  )
}
