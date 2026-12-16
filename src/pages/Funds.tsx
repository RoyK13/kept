import { useState } from 'react'
import { useAppData } from '@/data/AppData'
import {
  searchWords,
  useSchemeSearch,
  useWatchActions,
  useWatchlist,
  type Scheme,
} from '@/data/mfNavs'
import { Button } from '@/components/ui/Button'
import { Card, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { Skeleton } from '@/components/ui/Skeleton'
import { formatINR } from '@/lib/finance/money'
import { navChange } from '@/lib/fd/navChange'

const dateFmt = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
const navFmt = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})
const fmtDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00`))

/** AMFI category text looks like "Open Ended Schemes(Equity Scheme - Flexi Cap Fund)". Show the part in brackets. */
const shortCategory = (c: string | null) => (c ? (/\((.*)\)/.exec(c)?.[1] ?? c) : null)

const field = 'h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm'

export default function Funds() {
  const { mode } = useAppData()
  const [query, setQuery] = useState('')
  const [growthOnly, setGrowthOnly] = useState(true)
  const watch = useWatchlist()
  const search = useSchemeSearch(query, growthOnly)
  const { add, remove, setUnits } = useWatchActions()
  const watched = new Set((watch.data ?? []).map((s) => s.code))
  const typed = searchWords(query).join('').length

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div>
        <h1 className="text-[34px] font-bold leading-tight tracking-tight">Mutual funds</h1>
        <p className="mt-1 text-ink-2">
          Search any scheme and keep the ones you follow in a list. NAVs come from AMFI, the
          official industry source, and are refreshed once a day.
        </p>
      </div>

      {mode === 'demo' ? (
        <EmptyState
          title="Funds load when you are signed in"
          body="NAVs come from Kept's shared table and your watchlist is saved to your account, which the demo does not use. Sign in to use them."
        />
      ) : (
        <>
          <Card className="grid gap-3">
            <CardTitle>Your watchlist</CardTitle>
            {watch.isPending ? (
              <Skeleton className="h-16" />
            ) : watch.isError && !watch.data ? (
              <p className="text-ink-2">
                Could not load your list. Check your connection and reload.
              </p>
            ) : watch.data.length === 0 ? (
              <p className="text-ink-2">
                No funds yet. Search below and add the ones you want to follow.
              </p>
            ) : (
              <>
                <Holdings list={watch.data} />
                <ul>
                  {watch.data.map((s) => (
                    <SchemeRow
                      key={s.code}
                      s={s}
                      action={
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <UnitsInput
                            s={s}
                            onSave={(units) => setUnits.mutate({ code: s.code, units })}
                          />
                          <Button
                            variant="secondary"
                            onClick={() => remove.mutate(s.code)}
                            disabled={remove.isPending}
                          >
                            Remove
                          </Button>
                        </div>
                      }
                    />
                  ))}
                </ul>
              </>
            )}
          </Card>

          <Card className="grid gap-3">
            <CardTitle>Find a fund</CardTitle>
            <label className="grid gap-1.5 text-[13px] font-medium">
              Fund name
              <input
                className={field}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="For example: parag parikh flexi"
                autoComplete="off"
                inputMode="search"
              />
            </label>
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={growthOnly}
                onChange={(e) => setGrowthOnly(e.target.checked)}
              />
              Growth option only
            </label>

            {typed < 3 ? (
              <p className="text-[13px] text-ink-2">Type at least 3 letters of the fund name.</p>
            ) : search.isPending ? (
              <Skeleton className="h-16" />
            ) : search.isError ? (
              <p className="text-ink-2">Search failed. Check your connection and try again.</p>
            ) : search.data.length === 0 ? (
              <p className="text-ink-2">
                No fund matches that. Try fewer words
                {growthOnly ? ', or untick Growth option only' : ''}. If the list is empty for every
                search, the daily NAV check has not run yet.
              </p>
            ) : (
              <ul>
                {search.data.map((s) => (
                  <SchemeRow
                    key={s.code}
                    s={s}
                    action={
                      watched.has(s.code) ? (
                        <span className="text-[13px] text-ink-2">On your list</span>
                      ) : (
                        <Button
                          variant="secondary"
                          onClick={() => add.mutate(s.code)}
                          disabled={add.isPending}
                        >
                          Add
                        </Button>
                      )
                    }
                  />
                ))}
              </ul>
            )}
            {search.data && search.data.length === 25 && (
              <p className="text-[12.5px] text-ink-2">
                Showing the first 25. Add more words to narrow it down.
              </p>
            )}
            {(add.isError || remove.isError || setUnits.isError) && (
              <p className="text-[13px] font-medium text-bad">
                Could not save that change. Try again.
              </p>
            )}
          </Card>
        </>
      )}

      <p className="text-[12.5px] text-ink-2">
        For information only, not investment advice. A NAV is the price of one unit on the date
        shown. It is not a return, and past NAVs do not predict future ones. Check AMFI or the fund
        house before you decide anything.
      </p>
    </div>
  )
}

function SchemeRow({ s, action }: { s: Scheme; action: React.ReactNode }) {
  const meta = [
    s.fundHouse,
    shortCategory(s.category),
    [s.plan, s.option].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-grid py-3 last:border-0">
      <div className="min-w-0">
        <p className="text-[14px] font-medium leading-snug">{s.name}</p>
        <p className="mt-0.5 text-[12.5px] text-ink-2">{meta}</p>
      </div>
      <div className="text-right">
        <p className="text-[17px] font-bold tabular-nums">₹{navFmt.format(s.nav)}</p>
        <p className="text-[12px] text-ink-2">NAV on {fmtDate(s.navDate)}</p>
        <Change s={s} />
      </div>
      <div className="col-span-2 justify-self-end">{action}</div>
    </li>
  )
}

function Change({ s }: { s: Scheme }) {
  const c = navChange(s.nav, s.prevNav)
  if (!c || !s.prevNavDate) return null
  const up = c.amount > 0
  const flat = Math.abs(c.pct) < 0.005
  const sign = flat ? '' : up ? '+' : '-'
  const word = up ? 'Up' : 'Down'
  return (
    <p
      className={`mt-0.5 text-[12.5px] font-medium tabular-nums ${flat ? 'text-ink-2' : up ? 'text-good' : 'text-bad'}`}
    >
      {flat
        ? `No change since ${fmtDate(s.prevNavDate)}`
        : `${word} ${sign}${navFmt.format(Math.abs(c.amount))} (${sign}${Math.abs(c.pct).toFixed(2)}%) since ${fmtDate(s.prevNavDate)}`}
    </p>
  )
}

/** What the funds are worth now, from the units the person entered. Funds without units are left out of the total. */
function Holdings({ list }: { list: Scheme[] }) {
  const held = list.filter((s) => s.units != null && s.units > 0)
  if (held.length === 0)
    return (
      <p className="text-[13px] text-ink-2">
        Enter the units you hold in a fund to see what your holding is worth at the latest NAV.
      </p>
    )
  const total = held.reduce((a, s) => a + (s.units ?? 0) * s.nav, 0)
  return (
    <p className="text-[15px]">
      Your holdings are worth about{' '}
      <strong className="font-semibold">{formatINR(Math.round(total) * 100)}</strong> at the latest
      NAVs
      {held.length < list.length && `, counting ${held.length} of ${list.length} funds`}.
    </p>
  )
}

function UnitsInput({ s, onSave }: { s: Scheme; onSave: (units: number | null) => void }) {
  const [value, setValue] = useState(s.units == null ? '' : String(s.units))
  const n = value.trim() === '' ? null : Number(value)
  const invalid = n !== null && (!Number.isFinite(n) || n < 0)
  function commit() {
    if (invalid || n === (s.units ?? null)) return
    onSave(n)
  }
  return (
    <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
      Units held
      <input
        inputMode="decimal"
        className="h-9 w-28 rounded-ctl border border-ctl bg-surface px-2 text-[13px] text-ink"
        value={value}
        placeholder="Optional"
        aria-invalid={invalid}
        aria-label={`Units of ${s.name} you hold`}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit()
        }}
      />
      {s.units != null && s.units > 0 && !invalid && (
        <span className="tabular text-ink">{formatINR(Math.round(s.units * s.nav) * 100)}</span>
      )}
    </label>
  )
}
