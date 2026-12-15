import { addDays, fromISO, type ISODate } from '@/lib/finance/dates'

const MONTH = new Intl.DateTimeFormat('en-IN', { month: 'short' })
const MONTH_LONG = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })

export function dayLabel(d: ISODate, today: ISODate): string {
  if (d === today) return 'Today'
  if (d === addDays(today, -1)) return 'Yesterday'
  const x = fromISO(d)
  return `${MONTH.format(x)} ${x.getDate()}`
}

export function monthLabel(monthISO: ISODate): string {
  return MONTH_LONG.format(fromISO(monthISO))
}

export const catColor = (slot: number) => `var(--s${slot})`

/** Parses a rupee amount typed by a person: "1,200", "₹ 45.5". Returns null when it is not a positive number. */
export function parseRupees(text: string): number | null {
  const cleaned = text.replace(/[₹,\s]/g, '')
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null
  const v = Number(cleaned)
  return v > 0 ? v : null
}
