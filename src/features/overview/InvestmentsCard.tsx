import { useNavigate } from 'react-router'
import { useAppData } from '@/data/AppData'
import { useFdRates } from '@/data/fdRates'
import { useWatchlist, type Scheme } from '@/data/mfNavs'
import { Button } from '@/components/ui/Button'
import { Card, CardTitle } from '@/components/ui/Card'

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const navFmt = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})

/** The best FD rates and your followed fund NAVs at a glance. Both lists are short. The full screens have the rest. */
export function InvestmentsCard() {
  const nav = useNavigate()
  const { mode } = useAppData()
  const rates = useFdRates()
  const funds = useWatchlist()
  const signedIn = mode === 'user'

  const top = (rates.data ?? [])
    .filter((r) => r.generalPct !== null)
    .sort((a, b) => (b.generalPct ?? 0) - (a.generalPct ?? 0))
    .slice(0, 3)
  const checked = (rates.data ?? [])
    .map((r) => r.fetchedAt)
    .filter((x): x is string => !!x)
    .sort()
    .at(-1)

  return (
    <Card className="grid gap-5">
      <CardTitle>Investments</CardTitle>

      <section aria-labelledby="ov-fd" className="grid gap-2">
        <h3 id="ov-fd" className="text-[13px] font-semibold">
          Top FD rates
        </h3>
        {!signedIn ? (
          <p className="text-[13px] text-ink-2">Sign in to see current FD rates.</p>
        ) : rates.isPending ? (
          <p className="text-[13px] text-ink-2">Loading rates.</p>
        ) : top.length === 0 ? (
          <p className="text-[13px] text-ink-2">No rates saved yet.</p>
        ) : (
          <>
            <ul>
              {top.map((r) => (
                <li
                  key={r.bank}
                  className="flex items-baseline justify-between gap-3 border-b border-grid py-2 text-[13px] last:border-0"
                >
                  <span className="min-w-0 truncate">{r.label}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {r.kind === 'full' ? '' : 'Up to '}
                    {(r.generalPct ?? 0).toFixed(2)}%
                  </span>
                </li>
              ))}
            </ul>
            {checked && (
              <p className="text-[12px] text-ink-2">
                Checked {dateFmt.format(new Date(checked))}. General rates.
              </p>
            )}
          </>
        )}
        <Button variant="secondary" block onClick={() => nav('/rates')}>
          All FD rates
        </Button>
      </section>

      <section aria-labelledby="ov-mf" className="grid gap-2 border-t border-grid pt-5">
        <h3 id="ov-mf" className="text-[13px] font-semibold">
          Your mutual funds
        </h3>
        {!signedIn ? (
          <p className="text-[13px] text-ink-2">Sign in to follow mutual fund NAVs.</p>
        ) : funds.isPending ? (
          <p className="text-[13px] text-ink-2">Loading funds.</p>
        ) : !funds.data || funds.data.length === 0 ? (
          <p className="text-[13px] text-ink-2">
            You are not following any fund yet. Add one to see its NAV here.
          </p>
        ) : (
          <ul>
            {funds.data.slice(0, 3).map((s) => (
              <FundRow key={s.code} s={s} />
            ))}
          </ul>
        )}
        <Button variant="secondary" block onClick={() => nav('/funds')}>
          {funds.data && funds.data.length > 0 ? 'All mutual funds' : 'Find a mutual fund'}
        </Button>
      </section>
    </Card>
  )
}

function FundRow({ s }: { s: Scheme }) {
  return (
    <li className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 border-b border-grid py-2 text-[13px] last:border-0">
      <span className="min-w-0 truncate">{s.name}</span>
      <span className="font-semibold tabular-nums">₹{navFmt.format(s.nav)}</span>
      <span className="text-[12px] text-ink-2">
        NAV on {dateFmt.format(new Date(`${s.navDate}T00:00:00`))}
      </span>
    </li>
  )
}
