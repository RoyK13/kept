/** Money is held as integer paise everywhere. Convert only at the edges (input and display). */
export type Paise = number

export function rupeesToPaise(rupees: number): Paise {
  return Math.round(rupees * 100)
}

export function paiseToRupees(p: Paise): number {
  return p / 100
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const inrFull = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

/** ₹12,000 (whole rupees) or ₹12,000.50 when there are paise. Negative values show a leading minus. */
export function formatINR(p: Paise, opts: { signed?: boolean } = {}): string {
  const abs = Math.abs(p)
  const body = abs % 100 === 0 ? inr.format(abs / 100) : inrFull.format(abs / 100)
  const sign = p < 0 ? '-' : opts.signed && p > 0 ? '+' : ''
  return `${sign}₹${body}`
}
