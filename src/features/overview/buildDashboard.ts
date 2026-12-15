import {
  addDays,
  addMonths,
  daysLeftIncludingToday,
  monthStart,
  type ISODate,
} from '@/lib/finance/dates'
import type { Paise } from '@/lib/finance/money'
import {
  averageMonthlySpend,
  counts,
  inMonth,
  spendByCategory,
  sum,
  totalsByMonth,
} from '@/lib/finance/aggregate'
import { billsPerMonth } from '@/lib/finance/lean'
import { cushionMonths, incomeRange, type IncomeRange } from '@/lib/finance/cushion'
import { paceProjection, paceStatus, type Pace, type PaceStatus } from '@/lib/finance/pace'
import { billFallsIn, safeToSpend, type SafeToSpend } from '@/lib/finance/safeToSpend'
import type { Budget, BillRow, Category, MonthRow, Settings, Transaction } from '@/data/types'

export type CategoryRow = {
  categoryId: string | null
  name: string
  slot: number
  spentPaise: Paise
  limitPaise: Paise | null
  pct: number | null
}

export type Dashboard = {
  safe: SafeToSpend
  pace: Pace
  status: PaceStatus
  statusReason: string
  plannedTotalPaise: Paise
  categories: CategoryRow[]
  cushionMonths: number | null
  avgMonthlySpendPaise: Paise | null
  /** What the active bills cost in an average month. */
  billsMonthlyPaise: Paise
  needsReviewCount: number
  recent: Transaction[]
  insights: string[]
  incomeRange: IncomeRange | null
  hasBudget: boolean
}

/** What a percentage budget is a percentage of: expected income, else typical income, else income so far. */
export function incomeBasis(month: MonthRow, settings: Settings, incomeSoFar: Paise): Paise {
  return month.expectedIncomePaise ?? settings.typicalIncomePaise ?? incomeSoFar
}

export function budgetLimit(b: Budget, basis: Paise): Paise {
  if (b.limitPaise !== null) return b.limitPaise
  return Math.round(((b.percent ?? 0) / 100) * basis)
}

const pctOver = (a: number, b: number) => Math.round(((a - b) / b) * 100)

export function buildInsights(input: {
  today: ISODate
  txns: Transaction[]
  categories: Category[]
  rows: CategoryRow[]
}): string[] {
  const out: string[] = []
  const name = (id: string | null) => input.categories.find((c) => c.id === id)?.name

  // 1. A category running well above its usual week.
  const weekFrom = addDays(input.today, -6)
  const spendIn = (from: ISODate, to: ISODate, id: string | null) =>
    input.txns
      .filter(
        (t) =>
          t.kind === 'expense' &&
          counts(t) &&
          t.categoryId === id &&
          t.occurredOn >= from &&
          t.occurredOn <= to,
      )
      .reduce((a, t) => a + t.amountPaise, 0)
  let best: { id: string; pct: number } | null = null
  for (const c of input.categories) {
    const thisWeek = spendIn(weekFrom, input.today, c.id)
    const priorWeeks = [1, 2, 3, 4].map((w) =>
      spendIn(addDays(input.today, -6 - 7 * w), addDays(input.today, -7 * w), c.id),
    )
    // "Usual" only means something if the category showed up in at least two of the last four weeks.
    if (priorWeeks.filter((v) => v > 0).length < 2) continue
    const usual = priorWeeks.reduce((a, b) => a + b, 0) / 4
    if (usual > 0 && thisWeek >= 30000 && thisWeek >= usual * 1.3) {
      const pct = pctOver(thisWeek, usual)
      if (!best || pct > best.pct) best = { id: c.id, pct }
    }
  }
  if (best) {
    out.push(
      best.pct >= 100
        ? `${name(best.id)} ran more than double your usual this week.`
        : `${name(best.id)} ran ${best.pct}% above your usual this week.`,
    )
  }

  // 2. A budget getting close to its limit. One big payment (like rent) is not a habit, so it is skipped.
  const days = daysLeftIncludingToday(input.today)
  const month = monthStart(input.today)
  const isOneBigPayment = (categoryId: string | null, spent: number) => {
    const biggest = input.txns
      .filter(
        (t) =>
          t.kind === 'expense' && counts(t) && t.categoryId === categoryId && t.occurredOn >= month,
      )
      .reduce((a, t) => Math.max(a, t.amountPaise), 0)
    return spent > 0 && biggest / spent >= 0.8
  }
  const close = input.rows
    .filter(
      (r) =>
        r.pct !== null &&
        r.pct >= 80 &&
        r.limitPaise &&
        !isOneBigPayment(r.categoryId, r.spentPaise),
    )
    .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0]
  if (close) {
    const left = days === 1 ? 'today is the last day' : `${days} days left`
    out.push(`${close.name} is at ${close.pct}% of its budget, with ${left}.`)
  }
  return out
}

export function buildDashboard(input: {
  today: ISODate
  settings: Settings
  categories: Category[]
  txns: Transaction[]
  month: MonthRow
  budgets: Budget[]
  prevBudgets: Budget[]
  bills: BillRow[]
}): Dashboard {
  const { today, settings, categories, txns, month, budgets, bills } = input
  const m = monthStart(today)
  const thisMonth = txns.filter((t) => inMonth(t, m) && t.occurredOn <= today)
  const incomeSoFar = sum(thisMonth, 'income')
  const basis = incomeBasis(month, settings, incomeSoFar)

  // Rollover: unspent budget from last month is added to this month's limit when the budget asks for it.
  const prevMonth = addMonths(m, -1)
  const prevSpend = spendByCategory(txns, prevMonth)
  const prevBasis = settings.typicalIncomePaise ?? basis
  const limitFor = (b: Budget): Paise => {
    let limit = budgetLimit(b, basis)
    if (b.rollover) {
      const prev = input.prevBudgets.find((p) => p.categoryId === b.categoryId)
      if (prev)
        limit += Math.max(0, budgetLimit(prev, prevBasis) - (prevSpend.get(b.categoryId) ?? 0))
    }
    return limit
  }

  const spend = spendByCategory(txns, m)
  const rows: CategoryRow[] = []
  let plannedTotal = 0
  for (const b of budgets) {
    const c = categories.find((x) => x.id === b.categoryId)
    if (!c || c.archived) continue
    const limit = limitFor(b)
    plannedTotal += limit
    const spent = spend.get(c.id) ?? 0
    rows.push({
      categoryId: c.id,
      name: c.name,
      slot: c.slot,
      spentPaise: spent,
      limitPaise: limit,
      pct: limit > 0 ? Math.round((spent / limit) * 100) : null,
    })
  }
  // Categories without a budget still show where money went.
  for (const c of categories) {
    if (rows.some((r) => r.categoryId === c.id)) continue
    const spent = spend.get(c.id) ?? 0
    if (spent > 0)
      rows.push({
        categoryId: c.id,
        name: c.name,
        slot: c.slot,
        spentPaise: spent,
        limitPaise: null,
        pct: null,
      })
  }
  const uncategorised = spend.get(null) ?? 0
  if (uncategorised > 0) {
    rows.push({
      categoryId: null,
      name: 'Uncategorised',
      slot: 8,
      spentPaise: uncategorised,
      limitPaise: null,
      pct: null,
    })
  }

  const safe = safeToSpend({
    today,
    carriedOverPaise: month.carriedOverPaise,
    txns: thisMonth,
    bills: bills.map((b) => ({
      id: b.id,
      name: b.name,
      amountPaise: b.amountPaise,
      dueDay: b.dueDay,
      everyMonths: b.everyMonths,
      dueMonth: b.dueMonth,
      active: b.active,
    })),
    setAsidePaise: settings.setAsideMonthlyPaise,
    taxSetAsidePercent: settings.taxSetAsidePercent,
  })

  const upfront = bills
    .filter((b) => b.active && b.dueDay === 1 && billFallsIn(b, Number(today.slice(5, 7))))
    .reduce((a, b) => a + b.amountPaise, 0)
  const pace = paceProjection({
    today,
    txns,
    plannedTotalPaise: plannedTotal,
    upfrontPaise: Math.min(upfront, plannedTotal),
  })
  const { status, reason } = paceStatus({
    actualToDatePaise: pace.actualToDatePaise,
    plannedToDatePaise: pace.plannedToDatePaise,
    freePaise: safe.freePaise,
  })

  const avg = averageMonthlySpend(txns, m)
  const totals = totalsByMonth(txns)
  const pastIncomes = [1, 2, 3].map((i) => totals.get(addMonths(m, -i))?.income ?? 0)

  return {
    safe,
    pace,
    status,
    statusReason: reason,
    plannedTotalPaise: plannedTotal,
    categories: rows.sort(
      (a, b) => (b.limitPaise ?? 0) - (a.limitPaise ?? 0) || b.spentPaise - a.spentPaise,
    ),
    cushionMonths: cushionMonths(settings.savingsPaise, avg),
    avgMonthlySpendPaise: avg,
    billsMonthlyPaise: billsPerMonth(bills),
    needsReviewCount: thisMonth.filter(
      (t) => t.kind === 'expense' && counts(t) && t.categoryId === null,
    ).length,
    recent: [...thisMonth].sort((a, b) => (a.occurredOn < b.occurredOn ? 1 : -1)).slice(0, 4),
    insights: buildInsights({ today, txns, categories, rows }),
    incomeRange: incomeRange(pastIncomes),
    hasBudget: budgets.length > 0,
  }
}
