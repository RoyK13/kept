/** All dates are plain calendar days in the user's local time, written YYYY-MM-DD. */
export type ISODate = string

export function toISO(d: Date): ISODate {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function monthStart(d: ISODate): ISODate {
  return `${d.slice(0, 7)}-01`
}

export function daysInMonth(d: ISODate): number {
  const [y, m] = d.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}

export function dayOfMonth(d: ISODate): number {
  return Number(d.slice(8, 10))
}

export function addDays(d: ISODate, n: number): ISODate {
  const x = fromISO(d)
  x.setDate(x.getDate() + n)
  return toISO(x)
}

export function addMonths(monthISO: ISODate, n: number): ISODate {
  const [y, m] = monthISO.split('-').map(Number)
  return toISO(new Date(y, m - 1 + n, 1))
}

/** Days left in the month including today. */
export function daysLeftIncludingToday(today: ISODate): number {
  return daysInMonth(today) - dayOfMonth(today) + 1
}
