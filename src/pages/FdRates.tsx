import { useState } from 'react'
import { useAppData } from '@/data/AppData'
import { useFdRates } from '@/data/fdRates'
import { useSettings } from '@/data/hooks'
import { formatINR } from '@/lib/finance/money'
import {
  bestGeneral,
  daysSince,
  STALE_AFTER_DAYS,
  yearlyInterest,
  type FdRate,
} from '@/lib/fd/insight'
import { Card, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const pct = (n: number) => `${n.toFixed(2)}%`

export default function FdRates() {
  const { mode } = useAppData()
  const rates = useFdRates()
  const settings = useSettings()
  const [now] = useState(() => new Date())

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div>
        <h1 className="text-[34px] font-bold leading-tight tracking-tight">FD rates</h1>
        <p className="mt-1 text-ink-2">
          Fixed deposit rates as each bank publishes them on its own page. Kept checks them once a
          week, so a rate can change in between.
        </p>
      </div>

      {mode === 'demo' || !rates.isEnabled ? (
        <EmptyState
          title="Rates load when you are signed in"
          body="FD rates come from Kept's shared rate table, which the demo does not use. Sign in to see them."
        />
      ) : rates.isPending ? (
        <div aria-busy="true" className="grid gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      ) : rates.isError && !rates.data ? (
        <EmptyState
          title="Could not load the rates"
          body="Check your connection and reload. Nothing else in Kept is affected."
        />
      ) : rates.data.every((r) => r.generalPct === null) ? (
        <EmptyState
          title="No rates yet"
          body="The weekly check has not run yet, so there is nothing to show. The bank links below still work."
        />
      ) : null}

      {rates.isSuccess && mode !== 'demo' && (
        <>
          <IdleSavings rows={rates.data} savings={settings.data?.savingsPaise ?? 0} />
          <div className="grid gap-4">
            {rates.data.map((r) => (
              <BankCard key={r.bank} r={r} now={now} />
            ))}
          </div>
        </>
      )}

      <p className="text-[12.5px] text-ink-2">
        For information only, not investment advice. Deposits in banks are insured up to ₹5 lakh per
        person per bank by DICGC, so spreading a large amount across banks changes how much is
        covered. Rates shown for some banks are the highest across tenures and the rate for your
        tenure may be lower. Check the bank&apos;s own page before you invest.
      </p>
    </div>
  )
}

const SLAB_KEY = 'kept-fd-slab'
const SLABS = [0, 5, 10, 15, 20, 25, 30]
const selectField = 'h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm'

/** One year or longer, so "per year" is a fair way to read the rate. */
const isYearOrMore = (tenor: string) => /^\d+ years?\b/i.test(tenor)

function IdleSavings({ rows, savings }: { rows: FdRate[]; savings: number }) {
  const best = bestGeneral(rows)
  const sbi = rows.find((r) => r.bank === 'sbi')
  const tenors = (sbi?.detail ?? []).filter((t) => isYearOrMore(t.tenor))
  const [tenor, setTenor] = useState('')
  const [slab, setSlab] = useState(() => localStorage.getItem(SLAB_KEY) ?? '')
  if (!best || best.generalPct === null) return null
  if (savings <= 0) {
    return (
      <Card>
        <CardTitle>What your savings could earn</CardTitle>
        <p className="mt-1 text-ink-2">
          Add your savings in Settings and Kept will show what they could earn in a fixed deposit.
        </p>
      </Card>
    )
  }

  const picked = tenors.find((t) => t.tenor === tenor)
  const rate = picked ? picked.general : best.generalPct
  const source = picked ? `${sbi?.label}, ${picked.tenor}` : `${best.label}, highest listed`
  const interest = yearlyInterest(savings, rate)
  const taxPct = slab === '' ? null : Number(slab)
  const afterTax = taxPct === null ? null : Math.round((interest * (1 - taxPct / 100)) / 100) * 100

  return (
    <Card className="grid gap-3">
      <CardTitle>What your savings could earn</CardTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-[13px] font-medium">
          Tenure
          <select className={selectField} value={tenor} onChange={(e) => setTenor(e.target.value)}>
            <option value="">Highest rate listed</option>
            {tenors.map((t) => (
              <option key={t.tenor} value={t.tenor}>
                {sbi?.label}, {t.tenor}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Your income tax rate
          <select
            className={selectField}
            value={slab}
            onChange={(e) => {
              setSlab(e.target.value)
              if (e.target.value === '') localStorage.removeItem(SLAB_KEY)
              else localStorage.setItem(SLAB_KEY, e.target.value)
            }}
          >
            <option value="">Not set</option>
            {SLABS.map((p) => (
              <option key={p} value={p}>
                {p === 0 ? 'No tax (0%)' : `${p}%`}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-[17px]">
        {formatINR(savings)} at {pct(rate)} ({source}) would earn about{' '}
        <strong className="font-semibold">{formatINR(interest)}</strong> a year before tax.
        {afterTax !== null && (
          <>
            {' '}
            After tax at {taxPct}% that is about{' '}
            <strong className="font-semibold">{formatINR(afterTax)}</strong>.
          </>
        )}
      </p>
      {afterTax === null && (
        <p className="text-[13px] text-ink-2">
          Pick your tax rate to see it after tax. FD interest is added to your income and taxed at
          your slab.
        </p>
      )}
      <p className="text-[12.5px] text-ink-2">
        One year of simple interest at the rate shown. Banks pay compound interest on some deposits,
        and your deposit size and period change the figure. Compare it with what your savings
        account pays now.
      </p>
    </Card>
  )
}

function BankCard({ r, now }: { r: FdRate; now: Date }) {
  const age = daysSince(r.fetchedAt, now)
  const stale = age !== null && age > STALE_AFTER_DAYS
  return (
    <Card className="grid gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <CardTitle className="text-[15px]">{r.label}</CardTitle>
        {r.fetchedAt && (
          <span
            className={stale ? 'text-[12.5px] font-medium text-bad' : 'text-[12.5px] text-ink-2'}
          >
            {stale
              ? `Old rate, last checked ${dateFmt.format(new Date(r.fetchedAt))}`
              : `Checked ${dateFmt.format(new Date(r.fetchedAt))}`}
          </span>
        )}
      </div>

      {r.generalPct === null ? (
        <p className="text-ink-2">{r.note ?? 'No rate shown.'}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-4">
            <div>
              <dt className="text-[12.5px] text-ink-2">
                {r.kind === 'full' ? 'Highest, general' : 'Up to, general'}
              </dt>
              <dd className="text-[26px] font-bold tabular-nums tracking-tight">
                {pct(r.generalPct)}
              </dd>
            </div>
            <div>
              <dt className="text-[12.5px] text-ink-2">
                {r.kind === 'full' ? 'Highest, senior citizens' : 'Up to, senior citizens'}
              </dt>
              <dd className="text-[26px] font-bold tabular-nums tracking-tight">
                {r.seniorPct === null ? 'Not shown' : pct(r.seniorPct)}
              </dd>
            </div>
          </dl>
          {r.effectiveText && <p className="text-[12.5px] text-ink-2">{r.effectiveText}</p>}
          {r.note && <p className="text-[12.5px] text-ink-2">{r.note}</p>}
        </>
      )}

      {r.kind === 'full' && r.detail.length > 0 && (
        <details className="rounded-ctl border border-ring">
          <summary className="cursor-pointer px-3 py-2 text-[13px] font-medium">
            Rates by tenure
          </summary>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-ink-2">
                <th className="px-3 py-1.5 font-medium">Tenure</th>
                <th className="px-3 py-1.5 text-right font-medium">General</th>
                <th className="px-3 py-1.5 text-right font-medium">Senior</th>
              </tr>
            </thead>
            <tbody>
              {r.detail.map((t) => (
                <tr key={t.tenor} className="border-t border-ring">
                  <td className="px-3 py-1.5">{t.tenor}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{pct(t.general)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {t.senior === null ? '' : pct(t.senior)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      <a
        href={r.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="w-fit text-[13px] font-semibold underline decoration-axis underline-offset-[3px]"
      >
        Open the {r.label} rates page
      </a>
    </Card>
  )
}
