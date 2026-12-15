import type { ExportBundle } from '@/data/types'

/**
 * Makes one value safe for a CSV cell. A leading =, +, - or @ (or a tab/carriage return) can make
 * Excel and Sheets run it as a formula, so those get a leading apostrophe. Quotes are doubled.
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  let s = String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function transactionsToCsv(bundle: ExportBundle): string {
  const catName = new Map(bundle.categories.map((c) => [c.id, c.name]))
  const header = ['date', 'type', 'amount_rupees', 'category', 'payee', 'note', 'status', 'source', 'upi_ref']
  const rows = bundle.transactions.map((t) => [
    t.occurredOn,
    t.kind,
    (t.amountPaise / 100).toFixed(2), // numbers are written plainly, never with a leading sign
    t.categoryId ? (catName.get(t.categoryId) ?? '') : '',
    t.payee,
    t.note,
    t.status,
    t.source,
    t.upiRef,
  ])
  return [header, ...rows].map((r) => r.map((c) => csvCell(c as string | number | null)).join(',')).join('\r\n') + '\r\n'
}

export function download(filename: string, mime: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
