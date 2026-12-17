import { useState } from 'react'
import { Warning, CheckCircle, PencilSimple, PiggyBank, Check } from '@phosphor-icons/react'
import { useActions } from '@/data/hooks'
import { useToast } from '@/components/ui/Toast'
import { formatINR } from '@/lib/finance/money'
import { STATUS_LABEL } from '@/lib/finance/pace'
import { dayLabel, catColor } from '@/lib/format'
import type { ISODate } from '@/lib/finance/dates'
import { useCountUp, useFreshIds } from '@/lib/motion'
import { Segmented } from '@/components/ui/Segmented'
import { runway, scenarioIncome, type LeanScenario, type Runway } from '@/lib/finance/lean'
import { Bar } from '@/components/ui/Bar'
import { Card, CardTitle } from '@/components/ui/Card'
import type { Dashboard } from './buildDashboard'
import type { Category, Settings, Transaction } from '@/data/types'

const movedKey = (month: string) => `kept-setaside-moved:${month}`

/** Adds this month's set-aside amount to savings, once a month, with an Undo. */
function MoveToSavings({
  d,
  settings,
  month,
}: {
  d: Dashboard
  settings: Settings
  month: string
}) {
  const { updateSettings } = useActions()
  const toast = useToast()
  const [moved, setMoved] = useState(() => localStorage.getItem(movedKey(month)) === '1')
  const [busy, setBusy] = useState(false)
  const amount = d.safe.setAsidePaise

  async function move() {
    setBusy(true)
    const before = settings.savingsPaise
    const beforeOn = settings.savingsUpdatedOn
    await updateSettings({
      savingsPaise: before + amount,
      savingsUpdatedOn: new Date().toISOString().slice(0, 10),
    }).finally(() => setBusy(false))
    localStorage.setItem(movedKey(month), '1')
    setMoved(true)
    toast.show(`Added ${formatINR(amount)} to savings`, () => {
      localStorage.removeItem(movedKey(month))
      setMoved(false)
      void updateSettings({ savingsPaise: before, savingsUpdatedOn: beforeOn })
    })
  }

  if (moved) {
    return (
      <span className="inline-flex min-h-9 items-center gap-2 text-[13px] font-medium text-ink-2">
        <Check size={15} weight="bold" aria-hidden />
        Moved to savings this month
      </span>
    )
  }
  return (
    <button
      type="button"
      disabled={busy}
      onClick={move}
      className="inline-flex min-h-9 items-center gap-2 rounded-ctl border border-ctl bg-surface px-3 text-[13px] font-semibold text-ink disabled:opacity-50"
    >
      <PiggyBank size={15} aria-hidden />
      Move {formatINR(amount)} to savings
    </button>
  )
}

export function SafeToSpendCard({
  d,
  onEditMoney,
  settings,
  month,
  isCurrentMonth,
}: {
  d: Dashboard
  onEditMoney: () => void
  settings: Settings
  month: string
  isCurrentMonth: boolean
}) {
  const { safe } = d
  const perDay = useCountUp(safe.perDayPaise)
  const dayWord = safe.daysLeft === 1 ? 'today' : `for ${safe.daysLeft} days`
  const StatusIcon = d.status === 'on_pace' ? CheckCircle : Warning
  return (
    <Card className="grid gap-6 md:grid-cols-[1fr_260px] md:gap-7">
      <div>
        <div className="text-[13px] font-medium text-ink-2">Safe to spend today</div>
        <div
          className="mb-4 mt-3 text-[56px] font-semibold leading-none tracking-tighter md:text-[72px]"
          data-testid="safe-per-day"
        >
          {safe.overCommitted ? '₹0' : formatINR(Math.round(perDay / 100) * 100)}
          <span className="mt-2 block text-[15px] font-medium tracking-normal text-ink-2">
            {safe.overCommitted
              ? 'Your bills and savings are more than what is left'
              : `a day, ${dayWord}`}
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1.5 rounded-full border border-ring bg-plane py-1.5 pl-2 pr-3 text-[12.5px] font-medium"
          data-testid="status"
        >
          <StatusIcon
            size={16}
            className={d.status === 'on_pace' ? 'text-good' : 'text-[var(--warn-icon)]'}
          />
          {STATUS_LABEL[d.status]}
        </span>
        <p className="mt-3 max-w-sm text-[13px] text-ink-2">{d.statusReason}</p>
      </div>
      <div className="self-end text-[13px] tabular">
        <Row label="Left this month" value={formatINR(safe.leftPaise)} />
        <Row label="Bills still due" value={formatINR(-safe.billsDuePaise)} bad />
        <Row label="Set aside for goals" value={formatINR(-safe.setAsidePaise)} bad />
        {safe.taxSetAsidePaise > 0 && (
          <Row
            label={`Set aside for tax (${settings.taxSetAsidePercent}%)`}
            value={formatINR(-safe.taxSetAsidePaise)}
            bad
          />
        )}
        <div className="mt-1 flex justify-between border-t border-axis pt-2.5 font-semibold">
          <span>Free to spend</span>
          <span>{formatINR(safe.freePaise)}</span>
        </div>
        <button
          type="button"
          onClick={onEditMoney}
          className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-ctl border border-ctl bg-surface px-3 text-[13px] font-semibold text-ink"
        >
          <PencilSimple size={15} aria-hidden />
          Edit this month's money
        </button>
        {isCurrentMonth && d.safe.setAsidePaise > 0 && (
          <div className="mt-2">
            <MoveToSavings d={d} settings={settings} month={month} />
          </div>
        )}
      </div>
    </Card>
  )
}

function Row({ label, value, bad }: { label: string; value: string; bad?: boolean }) {
  return (
    <div className="flex justify-between py-[7px]">
      <span className="text-ink-2">{label}</span>
      <span className={bad ? 'text-bad' : undefined}>{value}</span>
    </div>
  )
}

export function CushionCard({
  d,
  settings,
  onEdit,
}: {
  d: Dashboard
  settings: Settings
  onEdit: () => void
}) {
  const months = d.cushionMonths
  const scaleMax = Math.max(4, Math.ceil(Math.max(settings.cushionTargetMonths, months ?? 0) + 1))
  const fill = months === null ? 0 : Math.min(100, (months / scaleMax) * 100)
  const target = (settings.cushionTargetMonths / scaleMax) * 100
  const unit = (n: number) => (n === 1 ? 'month' : 'months')
  return (
    <Card>
      <div className="text-[13px] font-medium text-ink-2">Cushion</div>
      {months === null ? (
        <p className="mt-3 text-[13px] text-ink-2">
          Add a month of spending and your savings, and Kept will show how many months they cover.
        </p>
      ) : (
        <>
          <div className="mb-1 mt-2.5 text-4xl font-semibold tracking-tight" data-testid="cushion">
            {months} <small className="text-[15px] font-medium text-ink-2">{unit(months)}</small>
          </div>
          <p className="text-[12.5px] text-ink-2">
            {formatINR(settings.savingsPaise)} saved covers {months} {unit(months)} at your usual
            spending.
          </p>
          {/* Shifted back by the same share as its position, so it stays inside at either end. */}
          <div className="mb-2 mt-4 flex text-[11.5px] text-ink-2">
            <span
              className="relative whitespace-nowrap"
              style={{ left: `${target}%`, transform: `translateX(-${target}%)` }}
            >
              Your target, {settings.cushionTargetMonths}
            </span>
          </div>
          <div className="relative mb-2 h-2 rounded bg-track">
            <i
              className="bar-fill absolute inset-y-0 left-0 rounded bg-btn"
              style={{ width: `${fill}%` }}
            />
            <u
              className="absolute -bottom-[5px] -top-[5px] w-0.5 bg-ink-2"
              style={{ left: `${target}%` }}
            />
          </div>
          <div className="flex justify-between text-[11.5px] text-ink-2">
            <span>0</span>
            <span>{scaleMax}</span>
          </div>
        </>
      )}
      <button
        type="button"
        onClick={onEdit}
        className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-ctl border border-ctl bg-surface px-3 text-[13px] font-semibold text-ink"
      >
        <PiggyBank size={15} aria-hidden />
        Update savings
      </button>
    </Card>
  )
}

export function CategoryCard({ d }: { d: Dashboard }) {
  return (
    <Card>
      <CardTitle>By category</CardTitle>
      {d.categories.length === 0 ? (
        <p className="mt-3 text-[13px] text-ink-2">Nothing spent yet this month.</p>
      ) : (
        <ul className="mt-1.5">
          {d.categories.map((c) => (
            <li key={c.categoryId ?? 'none'} className="py-2">
              <div className="mb-1.5 flex justify-between text-[13px]">
                <span>{c.name}</span>
                <span className="tabular text-ink-2">
                  <b className="font-semibold text-ink">{formatINR(c.spentPaise)}</b>
                  {c.limitPaise !== null && ` of ${formatINR(c.limitPaise).replace('₹', '')}`}
                </span>
              </div>
              <Bar
                pct={c.limitPaise ? (c.spentPaise / c.limitPaise) * 100 : 0}
                color={catColor(c.slot)}
              />
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export function RecentCard({
  d,
  today,
  categories,
  onReview,
}: {
  d: Dashboard
  today: ISODate
  categories: Category[]
  onReview: () => void
}) {
  const fresh = useFreshIds(d.recent.map((t) => t.id))
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <CardTitle>Recent</CardTitle>
      </div>
      {d.needsReviewCount > 0 && (
        <div className="my-2.5 flex items-center justify-between rounded-ctl border border-ring bg-plane px-3 py-2 text-[12.5px]">
          <span>
            {d.needsReviewCount}{' '}
            {d.needsReviewCount === 1 ? 'transaction needs' : 'transactions need'} a category
          </span>
          <button
            type="button"
            onClick={onReview}
            className="font-semibold underline decoration-axis underline-offset-[3px]"
          >
            Review
          </button>
        </div>
      )}
      {d.recent.length === 0 ? (
        <p className="mt-3 text-[13px] text-ink-2">No transactions yet. Add your first expense.</p>
      ) : (
        <table className="mt-1 w-full text-[13px]">
          <tbody>
            {d.recent.map((t) => (
              <TxnRow
                key={t.id}
                t={t}
                today={today}
                categories={categories}
                fresh={fresh.has(t.id)}
              />
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}

function TxnRow({
  t,
  today,
  categories,
  fresh,
}: {
  t: Transaction
  today: ISODate
  categories: Category[]
  fresh?: boolean
}) {
  const cat = categories.find((c) => c.id === t.categoryId)
  return (
    <tr className={`border-b border-grid last:border-0${fresh ? ' row-fresh' : ''}`}>
      <td className="w-24 py-2.5 text-ink-2">{dayLabel(t.occurredOn, today)}</td>
      <td className="py-2.5">{t.payee || (t.kind === 'income' ? 'Income' : 'Expense')}</td>
      <td className="hidden py-2.5 sm:table-cell">
        {t.kind === 'income' ? (
          'Income'
        ) : (
          <>
            <span
              className="mr-1.5 inline-block size-[9px] rounded-[3px]"
              style={{ background: cat ? catColor(cat.slot) : 'var(--axis)' }}
            />
            {cat?.name ?? 'No category'}
          </>
        )}
      </td>
      <td
        className={`tabular py-2.5 text-right font-medium ${t.kind === 'income' ? 'text-good' : 'text-bad'}`}
      >
        {formatINR(t.kind === 'income' ? t.amountPaise : -t.amountPaise, { signed: true })}
      </td>
    </tr>
  )
}

export function InsightsCard({ d }: { d: Dashboard }) {
  return (
    <Card>
      <CardTitle>This week</CardTitle>
      {d.insights.length === 0 ? (
        <p className="mt-3 text-[13px] text-ink-2">
          Nothing unusual. Spending looks like your normal week.
        </p>
      ) : (
        <ul className="mt-1">
          {d.insights.map((s) => (
            <li
              key={s}
              className="border-b border-grid py-3 text-[13px] leading-relaxed last:border-0"
            >
              {s}
            </li>
          ))}
        </ul>
      )}
      {d.incomeRange && (
        <p className="mt-3 border-t border-grid pt-3 text-[13px] leading-relaxed text-ink-2">
          Income has been landing between{' '}
          <b className="font-semibold text-ink">{formatINR(d.incomeRange.low)}</b> and{' '}
          <b className="font-semibold text-ink">{formatINR(d.incomeRange.high)}</b> a month.
        </p>
      )}
    </Card>
  )
}

const LEAN_OPTIONS: { value: LeanScenario; label: string }[] = [
  { value: 'none', label: 'No income' },
  { value: 'half', label: 'Half' },
  { value: 'low', label: 'Low month' },
]

function runwayText(r: Runway): string {
  if (r.kind === 'covered') return 'Covered'
  if (r.months === 0) return 'Under a month'
  if (r.months >= 24) return '2 years or more'
  return `${r.months} ${r.months === 1 ? 'month' : 'months'}`
}

/** How long the savings last if income drops, at usual spending and at bills only. */
export function LeanCard({ d, settings }: { d: Dashboard; settings: Settings }) {
  const [scenario, setScenario] = useState<LeanScenario>('none')
  const income = scenarioIncome(scenario, d.incomeRange, settings.typicalIncomePaise)
  const spend = d.avgMonthlySpendPaise
  const bills = d.billsMonthlyPaise
  const rows: { label: string; hint: string; monthly: number }[] = []
  if (spend) rows.push({ label: 'Spending as usual', hint: formatINR(spend), monthly: spend })
  if (bills > 0) rows.push({ label: 'Bills only', hint: formatINR(bills), monthly: bills })

  return (
    <Card>
      <CardTitle>If income drops</CardTitle>
      {rows.length === 0 ? (
        <p className="mt-2 text-[13px] text-ink-2">
          Add a month of spending or your bills and Kept will show how long your savings would last
          in a lean month.
        </p>
      ) : (
        <>
          <p className="mb-3 mt-1 text-[12.5px] text-ink-2">
            If your income for the next few months is:
          </p>
          <Segmented
            label="Lean month income"
            value={scenario}
            onChange={setScenario}
            options={LEAN_OPTIONS}
          />
          {income === null ? (
            <p className="mt-3 text-[13px] text-ink-2">
              {scenario === 'low'
                ? 'A low month comes from your last months of income. Kept needs two months of income recorded to work it out.'
                : 'Kept needs two months of income, or a typical monthly income in Settings, to work this out.'}
            </p>
          ) : (
            <>
              <p className="mt-3 text-[12.5px] text-ink-2">
                {income === 0
                  ? 'With no income coming in'
                  : `With ${formatINR(income)} a month coming in`}
                , your {formatINR(settings.savingsPaise)} of savings last:
              </p>
              <dl className="mt-2 grid gap-2">
                {rows.map((r) => {
                  const result = runway({
                    savingsPaise: settings.savingsPaise,
                    spendPaise: r.monthly,
                    incomePaise: income,
                  })
                  return (
                    <div
                      key={r.label}
                      className="flex items-baseline justify-between gap-3 border-b border-grid pb-2 last:border-0 last:pb-0"
                    >
                      <dt className="text-[13px]">
                        {r.label}
                        <span className="block text-xs text-ink-2">{r.hint} a month</span>
                      </dt>
                      <dd className="tabular text-[17px] font-semibold">{runwayText(result)}</dd>
                    </div>
                  )
                })}
              </dl>
              <p className="mt-3 text-xs text-ink-2">
                Your target is {settings.cushionTargetMonths}{' '}
                {settings.cushionTargetMonths === 1 ? 'month' : 'months'}. Spending as usual is your
                average over the last 3 months. Bills only is just the bills you have listed, not
                food or travel.
              </p>
            </>
          )}
        </>
      )}
    </Card>
  )
}
