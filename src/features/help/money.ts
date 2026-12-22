/**
 * Answers worked out from the person's own figures. Plain arithmetic on their device: no figure is
 * sent to the AI, and the AI does none of the maths.
 */
import type { BillRow, MonthRow, Settings, Transaction } from '@/data/types'
import type { Dashboard } from '@/features/overview/buildDashboard'
import { inMonth, sum } from '@/lib/finance/aggregate'
import { daysInMonth, monthStart, type ISODate } from '@/lib/finance/dates'
import { formatINR, type Paise } from '@/lib/finance/money'
import { billFallsIn, billsStillDue } from '@/lib/finance/safeToSpend'

export type Answer = {
  lines: string[]
  rows?: { label: string; value: string }[]
  after?: string[]
  note?: string
  link?: { to: string; label: string }
  /** Offers the choice of how much of the income to save. */
  choosePercent?: boolean
}

export type MoneyFacts = {
  today: ISODate
  settings: Settings
  month: MonthRow
  txns: Transaction[]
  bills: BillRow[]
  dashboard: Dashboard
}

export const SAVE_PERCENTS = [10, 15, 20, 30]
export const DEFAULT_SAVE_PERCENT = 20

/** "save 30%" typed into the box, when it is a sensible share. */
export function percentIn(question: string): number | null {
  const found = /(\d{1,2})\s*(?:%|percent)/i.exec(question)
  const n = found ? Number(found[1]) : 0
  return n >= 1 && n <= 90 ? n : null
}

const wholeRupees = (p: Paise) => Math.floor(p / 100) * 100
const months = (n: number) => `${n} ${n === 1 ? 'month' : 'months'}`
const forDays = (n: number) => (n === 1 ? 'for today' : `for the next ${n} days`)

function ordinal(n: number) {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}

const overview = { to: '/', label: 'Open Overview' }
const budgets = { to: '/budgets', label: 'Open Budgets' }
const settingsLink = { to: '/settings', label: 'Open Settings' }

function thisMonth({ txns, today }: MoneyFacts) {
  return txns.filter((t) => inMonth(t, monthStart(today)) && t.occurredOn <= today)
}

function billsThisMonth({ bills, today }: MoneyFacts) {
  const month = Number(today.slice(5, 7))
  return bills.filter((b) => b.active && billFallsIn(b, month))
}

/**
 * Save a share of the income received, keep tax and bills, and the rest is for spending.
 * Bills already paid are inside "spent", so only those still due are taken off a second time.
 */
function plan(f: MoneyFacts, percent: number): Answer {
  const txns = thisMonth(f)
  const income = sum(txns, 'income')
  if (income <= 0) {
    return {
      lines: [
        "You haven't recorded any income this month, so I can't suggest amounts yet.",
        "Add it on Overview with Edit this month's money, under Money came in today. Then ask me again.",
      ],
      link: overview,
    }
  }

  const spent = sum(txns, 'expense')
  const { safe, avgMonthlySpendPaise: usual } = f.dashboard
  const tax = safe.taxSetAsidePaise
  const bills = billsThisMonth(f).reduce((a, b) => a + b.amountPaise, 0)
  const spare = income - tax - bills
  const rows = [
    { label: 'Received this month', value: formatINR(income) },
    { label: 'Bills this month', value: formatINR(bills) },
    ...(tax > 0 ? [{ label: 'Tax to set aside', value: formatINR(tax) }] : []),
  ]
  if (spare <= 0) {
    return {
      lines: [
        tax > 0
          ? 'Your bills and tax take all the income recorded this month, so there is nothing left to split yet.'
          : 'Your bills take all the income recorded this month, so there is nothing left to split yet.',
      ],
      rows,
      after: [
        'Record any income still to come, and keep other spending as low as you can until then.',
      ],
      link: overview,
    }
  }

  const wanted = wholeRupees((income * percent) / 100)
  const save = Math.min(wanted, wholeRupees(spare))
  const spend = spare - save
  const perDay = wholeRupees(spend / daysInMonth(f.today))
  rows.push(
    { label: 'Suggested savings', value: formatINR(save) },
    { label: 'Suggested spending', value: formatINR(spend) },
  )

  const after: string[] = []
  if (save < wanted)
    after.push(`Bills and tax leave less than ${percent}% of your income, so save what you can.`)

  const left = income - tax - save - spent - safe.billsDuePaise
  if (spent === 0) after.push(`That is about ${formatINR(perDay)} a day across the month.`)
  if (left < 0) {
    after.push(
      `You have already gone ${formatINR(-left)} past this plan. Spend as little as you can, or save less this month.`,
    )
  } else {
    after.push(
      `After what you have spent and the bills still due, ${formatINR(left)} is left ${forDays(safe.daysLeft)}` +
        (safe.daysLeft > 1
          ? `, about ${formatINR(wholeRupees(left / safe.daysLeft))} a day.`
          : '.'),
    )
  }

  if (usual !== null) {
    const allowed = spend + bills
    after.push(
      usual > allowed
        ? `You usually spend about ${formatINR(wholeRupees(usual))} a month, ${formatINR(wholeRupees(usual - allowed))} more than this plan allows. Look at your largest category first.`
        : `You usually spend about ${formatINR(wholeRupees(usual))} a month, which fits this plan.`,
    )
  }

  const target = f.settings.cushionTargetMonths
  if (usual !== null && target > 0) {
    const need = target * usual - f.settings.savingsPaise
    if (need <= 0)
      after.push(`Your savings already cover your cushion target of ${months(target)}.`)
    else if (save > 0)
      after.push(
        `Saving ${formatINR(save)} a month, you would reach your cushion target of ${months(target)} in about ${months(Math.ceil(need / save))}.`,
      )
  }

  if (save > 0 && f.settings.setAsideMonthlyPaise !== save) {
    after.push(
      `Kept holds back ${formatINR(f.settings.setAsideMonthlyPaise)} a month now. To follow this plan, change Set aside each month in Settings to ${formatINR(save)}.`,
    )
  }
  if (f.month.carriedOverPaise > 0) {
    after.push(
      `The ${formatINR(f.month.carriedOverPaise)} carried over from last month is not counted here.`,
    )
  }

  return {
    lines: [`Saving ${percent}% of what you have received so far:`],
    rows,
    after,
    note: 'A common starting point, not financial advice. In a good month, save the same share so you have something for a slow one.',
    link: settingsLink,
    choosePercent: true,
  }
}

function today(f: MoneyFacts): Answer {
  const { safe } = f.dashboard
  const rows = [
    { label: 'Left this month', value: formatINR(safe.leftPaise) },
    { label: 'Bills still due', value: formatINR(safe.billsDuePaise) },
    { label: 'Set aside each month', value: formatINR(safe.setAsidePaise) },
    ...(safe.taxSetAsidePaise > 0
      ? [{ label: 'Tax to set aside', value: formatINR(safe.taxSetAsidePaise) }]
      : []),
    { label: 'Free to spend', value: formatINR(safe.freePaise) },
  ]
  let line: string
  if (safe.overCommitted)
    line = `Nothing for now. Your bills and savings are ${formatINR(-safe.freePaise)} more than what is left this month.`
  else if (safe.freePaise === 0)
    line = "Nothing is free to spend yet. Check that this month's money has been entered."
  else
    line = `${formatINR(safe.perDayPaise)} a day, ${safe.daysLeft === 1 ? 'today' : `for ${safe.daysLeft} days`}.`
  return { lines: [line], rows, link: overview }
}

function billsAnswer(f: MoneyFacts): Answer {
  if (!f.bills.some((b) => b.active)) {
    return {
      lines: [
        "You haven't added any bills. Add rent, internet and the like, and Kept will hold them back from what you can spend.",
      ],
      link: budgets,
    }
  }
  const falling = [...billsThisMonth(f)].sort((a, b) => a.dueDay - b.dueDay)
  const last = daysInMonth(f.today)
  const day = Number(f.today.slice(8))
  const total = falling.reduce((a, b) => a + b.amountPaise, 0)
  const after: string[] = []
  if (f.bills.some((b) => b.active && b.everyMonths > 1)) {
    after.push(
      `Counting the bills paid less often, your bills average ${formatINR(wholeRupees(f.dashboard.billsMonthlyPaise))} a month.`,
    )
  }
  return {
    lines: [
      falling.length === 0
        ? 'No bills fall this month.'
        : `${formatINR(total)} of bills this month, ${formatINR(billsStillDue(f.bills, f.today))} still due.`,
    ],
    rows: falling.map((b) => {
      const due = Math.min(b.dueDay, last)
      return {
        label: `${b.name}, ${due >= day ? 'due' : 'was due'} on the ${ordinal(due)}`,
        value: formatINR(b.amountPaise),
      }
    }),
    after,
    note: 'Kept treats a bill whose day has passed as paid. Record the payment as an expense so your figures stay right.',
    link: budgets,
  }
}

function spending(f: MoneyFacts): Answer {
  const total = sum(thisMonth(f), 'expense')
  if (total <= 0) {
    return { lines: ['Nothing spent yet this month.'], link: overview }
  }
  const top = f.dashboard.categories
    .filter((c) => c.spentPaise > 0)
    .sort((a, b) => b.spentPaise - a.spentPaise)
    .slice(0, 3)
  return {
    lines: [`You have spent ${formatINR(total)} this month. The largest:`],
    rows: top.map((c) => ({
      label: `${c.name}, ${Math.round((c.spentPaise / total) * 100)}%`,
      value: formatINR(c.spentPaise),
    })),
    link: { to: '/transactions', label: 'Open Activity' },
  }
}

function cushion(f: MoneyFacts): Answer {
  const { cushionMonths, avgMonthlySpendPaise: usual, billsMonthlyPaise: bills } = f.dashboard
  if (cushionMonths === null || usual === null) {
    return {
      lines: [
        'I need your savings and at least one earlier month of spending to work this out. Kept then compares the two.',
      ],
      link: overview,
    }
  }
  const after: string[] = []
  const savings = f.settings.savingsPaise
  if (bills > 0) {
    after.push(
      `Paying only your bills (${formatINR(wholeRupees(bills))} a month), about ${months(Math.floor((savings / bills) * 10) / 10)}.`,
    )
  }
  after.push(`Your target is ${months(f.settings.cushionTargetMonths)}.`)
  return {
    lines: [
      `${formatINR(savings)} of savings would cover about ${months(cushionMonths)} of your usual spending (${formatINR(wholeRupees(usual))} a month).`,
    ],
    after,
    link: overview,
  }
}

export function moneyAnswer(id: string, facts: MoneyFacts, savePercent: number): Answer {
  if (id === 'money-plan') return plan(facts, savePercent)
  if (id === 'money-today') return today(facts)
  if (id === 'money-bills') return billsAnswer(facts)
  if (id === 'money-spending') return spending(facts)
  return cushion(facts)
}
