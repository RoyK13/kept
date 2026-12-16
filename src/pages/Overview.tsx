import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { CaretLeft, CaretRight, GearSix } from '@phosphor-icons/react'
import { addMonths, daysInMonth, monthStart } from '@/lib/finance/dates'
import { monthLabel } from '@/lib/format'
import { useToday } from '@/lib/useToday'
import {
  useBills,
  useBudgets,
  useCategories,
  useMonthRow,
  useRecentTransactions,
  useSettings,
} from '@/data/hooks'
import { useOnline } from '@/data/offline'
import { buildDashboard } from '@/features/overview/buildDashboard'
import {
  CategoryCard,
  CushionCard,
  InsightsCard,
  LeanCard,
  RecentCard,
  SafeToSpendCard,
} from '@/features/overview/Cards'
import { InvestmentsCard } from '@/features/overview/InvestmentsCard'
import { PaceChart } from '@/features/overview/PaceChart'
import { MoneyDialog } from '@/features/overview/MoneyDialog'
import { QuickAddBar } from '@/features/add/QuickAddBar'
import { ThemeSwitch } from '@/components/ui/ThemeSwitch'
import { Card, CardTitle } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/Skeleton'
import { EmptyState } from '@/components/ui/EmptyState'
import { cn } from '@/lib/cn'

const iconBtn =
  'grid size-7 place-items-center rounded-ctl border border-ring bg-surface text-ink-2 disabled:opacity-40'

export default function Overview() {
  const realToday = useToday()
  const nav = useNavigate()
  const thisMonth = monthStart(realToday)
  const [month, setMonth] = useState(thisMonth)
  const [moneyOpen, setMoneyOpen] = useState(false)

  // Looking at a past month: treat its last day as "today" so the numbers are that month's final picture.
  const today =
    month === thisMonth
      ? realToday
      : `${month.slice(0, 7)}-${String(daysInMonth(month)).padStart(2, '0')}`

  const online = useOnline()
  const settings = useSettings()
  const categories = useCategories()
  const txns = useRecentTransactions(today)
  const monthRow = useMonthRow(month)
  const budgets = useBudgets(month)
  const prevBudgets = useBudgets(addMonths(month, -1))
  const bills = useBills()

  const queries = [settings, categories, txns, monthRow, budgets, prevBudgets, bills]
  // Saved figures stay on screen when a refresh fails, so only missing data counts as a failure.
  const failed = queries.some((q) => q.isError && q.data === undefined)
  const ready = queries.every((q) => q.data !== undefined)

  const header = (
    <div className="mb-6 flex min-h-11 items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-xl font-semibold tracking-tight">
        <button
          type="button"
          aria-label="Previous month"
          className={iconBtn}
          onClick={() => setMonth(addMonths(month, -1))}
        >
          <CaretLeft size={14} />
        </button>
        <h1 className="min-w-0">{monthLabel(month)}</h1>
        <button
          type="button"
          aria-label="Next month"
          className={iconBtn}
          disabled={month >= thisMonth}
          onClick={() => setMonth(addMonths(month, 1))}
        >
          <CaretRight size={14} />
        </button>
      </div>
      <div className="hidden md:block">
        <QuickAddBar />
      </div>
      <div className="flex items-center gap-2.5">
        <ThemeSwitch />
        <Link
          to="/settings"
          aria-label="Settings"
          className="grid size-9 place-items-center rounded-ctl border border-ring bg-surface text-ink-2 md:hidden"
        >
          <GearSix size={18} />
        </Link>
      </div>
    </div>
  )

  if (!ready && !online) {
    return (
      <>
        {header}
        <EmptyState
          title="Not saved on this device"
          body="Connect to the internet to see this month."
        />
      </>
    )
  }

  if (failed) {
    return (
      <>
        {header}
        <EmptyState
          title="Could not load your data"
          body="Check your connection and refresh the page."
        />
      </>
    )
  }
  if (!ready) {
    return (
      <div aria-busy="true" aria-label="Loading">
        {header}
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <Skeleton className="h-56" />
          <Skeleton className="h-56" />
        </div>
        <Skeleton className="mt-4 h-72" />
      </div>
    )
  }

  const d = buildDashboard({
    today,
    settings: settings.data!,
    categories: categories.data!,
    txns: txns.data!,
    month: monthRow.data!,
    budgets: budgets.data!,
    prevBudgets: prevBudgets.data!,
    bills: bills.data!,
  })
  const upfront = bills
    .data!.filter((b) => b.active && b.dueDay === 1)
    .reduce((a, b) => a + b.amountPaise, 0)
  const empty = txns.data!.length === 0
  const reviewNudge = d.needsReviewCount > 0 && (
    <div className="flex items-center justify-between rounded-ctl border border-ring bg-surface px-3.5 py-2.5 text-[13px] md:hidden">
      <span>{d.needsReviewCount} need a category</span>
      <button
        type="button"
        className="font-semibold underline decoration-axis underline-offset-[3px]"
        onClick={() => nav('/transactions?needs=category')}
      >
        Review
      </button>
    </div>
  )

  return (
    <div className="mx-auto max-w-[1100px]">
      {header}
      {empty && (
        <div className="mb-4">
          <EmptyState
            title="Add your first expense"
            body='Type something like "lunch 280" in the bar above, or tap Add. You can also set what you have in "Edit this month&apos;s money".'
          />
        </div>
      )}
      <div className="grid gap-4">
        <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
          <SafeToSpendCard
            d={d}
            onEditMoney={() => setMoneyOpen(true)}
            settings={settings.data!}
            month={month}
            isCurrentMonth={month === thisMonth}
          />
          <div className="grid gap-4 max-md:order-last">
            <CushionCard d={d} settings={settings.data!} onEdit={() => setMoneyOpen(true)} />
            <LeanCard d={d} settings={settings.data!} />
          </div>
        </div>
        {reviewNudge}
        <div className={cn('grid gap-4 md:grid-cols-[1.55fr_1fr]')}>
          <Card>
            <CardTitle className="mb-1">Spending pace</CardTitle>
            {d.hasBudget ? (
              <>
                <ul className="mb-1 flex gap-4 text-xs text-ink-2" aria-label="Chart key">
                  <li className="flex items-center gap-1.5">
                    <i
                      className="inline-block w-[18px] border-t-2"
                      style={{ borderColor: 'var(--line-actual)' }}
                    />
                    Actual
                  </li>
                  <li className="flex items-center gap-1.5">
                    <i
                      className="inline-block w-[18px] border-t-2 border-dashed"
                      style={{ borderColor: 'var(--pace)' }}
                    />
                    Planned pace
                  </li>
                  <li className="flex items-center gap-1.5">
                    <i
                      className="inline-block w-[18px] border-t-2 border-dotted"
                      style={{ borderColor: 'var(--line-proj)' }}
                    />
                    Projected
                  </li>
                </ul>
                <PaceChart
                  today={today}
                  pace={d.pace}
                  plannedTotalPaise={d.plannedTotalPaise}
                  upfrontPaise={Math.min(upfront, d.plannedTotalPaise)}
                />
              </>
            ) : (
              <EmptyState
                title="No budgets yet"
                body="Set a budget for each category to see how your spending compares with your plan."
                action={
                  <Link className="font-semibold underline underline-offset-[3px]" to="/budgets">
                    Set budgets
                  </Link>
                }
              />
            )}
          </Card>
          <CategoryCard d={d} />
        </div>
        <div className="grid gap-4 md:grid-cols-[1.55fr_1fr]">
          <RecentCard
            d={d}
            today={today}
            categories={categories.data!}
            onReview={() => nav('/transactions?needs=category')}
          />
          <div className="grid content-start gap-4">
            <InvestmentsCard />
            <InsightsCard d={d} />
          </div>
        </div>
      </div>
      <MoneyDialog
        key={`${month}-${moneyOpen}`}
        open={moneyOpen}
        onClose={() => setMoneyOpen(false)}
        month={month}
        row={monthRow.data!}
        settings={settings.data!}
        today={realToday}
      />
    </div>
  )
}
