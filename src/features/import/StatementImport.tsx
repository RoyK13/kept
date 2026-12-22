import { looksLikeCardBillOrTransfer } from '@/lib/parse/transfers'
import { useRef, useState } from 'react'
import { FileArrowUp, ArrowsLeftRight } from '@phosphor-icons/react'
import { useStore } from '@/data/AppData'
import { useCategories, useInvalidate, useMerchantRules } from '@/data/hooks'
import { guessCategory } from '@/lib/parse/quickAdd'
import {
  isDuplicate,
  parseStatementCsv,
  parseStatementText,
  type StatementEntry,
} from '@/lib/parse/statement'
import { PdfPasswordError, pdfToText } from '@/lib/parse/pdfText'
import { resolveCategory } from '@/features/add/useSaveEntry'
import { formatINR } from '@/lib/finance/money'
import { dayLabel } from '@/lib/format'
import { useToday } from '@/lib/useToday'
import { Button } from '@/components/ui/Button'
import { Card, CardTitle } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'

type Row = StatementEntry & {
  id: number
  on: boolean
  duplicate: boolean
  /** Looks like a card bill payment or a move between your own accounts. */
  moves: boolean
  categoryId: string | null
  categorySource: 'rule' | 'learned' | 'user' | null
}

const MAX_BYTES = 10 * 1024 * 1024
const field = 'h-9 rounded-ctl border border-ctl bg-surface px-2 text-[13px]'

export function StatementImport() {
  const store = useStore()
  const categories = useCategories().data ?? []
  const rules = useMerchantRules().data ?? []
  const invalidate = useInvalidate()
  const toast = useToast()
  const today = useToday()
  const input = useRef<HTMLInputElement>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [skipped, setSkipped] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<File | null>(null)
  const [password, setPassword] = useState('')

  const active = categories.filter((c) => !c.archived)

  async function build(entries: StatementEntry[]) {
    const learned = Object.fromEntries(rules.map((r) => [r.merchantKey, r.categoryId]))
    const dates = entries.map((e) => e.occurredOn).sort()
    const existing = await store.listTransactions({ from: dates[0], to: dates[dates.length - 1] })
    return entries.map((e, i): Row => {
      const guess = e.kind === 'expense' ? guessCategory(e.payee, learned) : null
      const duplicate = isDuplicate(e, existing)
      const moves = looksLikeCardBillOrTransfer(e.payee)
      return {
        ...e,
        id: i,
        duplicate,
        moves,
        on: !duplicate && !moves,
        categoryId: guess ? resolveCategory(guess.categoryHint, categories) : null,
        categorySource: guess?.categorySource ?? null,
      }
    })
  }

  async function read(file: File, pw?: string) {
    setError(null)
    if (file.size > MAX_BYTES) {
      setError('That file is over 10 MB. Export a shorter date range and try again.')
      return
    }
    if (!navigator.onLine) {
      setError('Importing a statement needs an internet connection.')
      return
    }
    setBusy(true)
    try {
      const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf'
      if (!isPdf && /\.(xlsx?|numbers)$/i.test(file.name)) {
        setError('Excel files are not read directly. Save the sheet as CSV and choose that file.')
        return
      }
      const text = isPdf ? await pdfToText(file, pw) : await file.text()
      const result = isPdf ? parseStatementText(text) : parseStatementCsv(text)
      if (!result.ok) {
        setError(result.reason)
        return
      }
      setRows(await build(result.entries))
      setSkipped(result.skipped)
      setFileName(file.name)
      setPending(null)
      setPassword('')
    } catch (e) {
      if (e instanceof PdfPasswordError) {
        setPending(file)
        setError(e.wrong ? 'That password did not work. Try again.' : null)
      } else {
        setError('Could not read that file. Try the CSV export instead.')
      }
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const patch = (id: number, p: Partial<Row>) =>
    setRows((rs) => rs && rs.map((r) => (r.id === id ? { ...r, ...p } : r)))

  const chosen = rows?.filter((r) => r.on) ?? []

  async function save() {
    if (chosen.length === 0) return
    setBusy(true)
    setError(null)
    const made: string[] = []
    try {
      for (let i = 0; i < chosen.length; i += 8) {
        const batch = await Promise.all(
          chosen.slice(i, i + 8).map((r) =>
            store.addTransaction({
              kind: r.kind,
              amountPaise: r.amountPaise,
              occurredOn: r.occurredOn,
              payee: r.payee,
              note: null,
              categoryId: r.kind === 'expense' ? r.categoryId : null,
              categorySource: r.kind === 'expense' && r.categoryId ? r.categorySource : null,
              confidence: null,
              source: 'statement',
              upiRef: r.upiRef,
              status: 'completed',
            }),
          ),
        )
        made.push(...batch.map((t) => t.id))
      }
      await invalidate()
      const count = made.length
      setRows(null)
      toast.show(`Added ${count} ${count === 1 ? 'entry' : 'entries'} from your statement`, () => {
        void Promise.all(made.map((id) => store.deleteTransaction(id))).then(() => invalidate())
      })
    } catch {
      await invalidate()
      setError(
        made.length > 0
          ? `Saved ${made.length} entries, then something went wrong. Check Activity before trying again so nothing is added twice.`
          : 'Could not save. Nothing was added, so you can try again.',
      )
    } finally {
      setBusy(false)
    }
  }

  const needCheck = rows?.filter((r) => r.on && r.uncertain).length ?? 0
  const dupes = rows?.filter((r) => r.duplicate).length ?? 0
  const moved = rows?.filter((r) => r.moves && !r.duplicate).length ?? 0

  return (
    <Card>
      <CardTitle>Import a statement</CardTitle>
      <p className="mt-1 text-[13px] text-ink-2">
        Add expenses and income from a bank or UPI statement (CSV or PDF). The file is read in this
        browser and is never uploaded. Only the rows you confirm are saved.
      </p>

      {!rows && !pending && (
        <div className="mt-3">
          <input
            ref={input}
            type="file"
            accept=".csv,.tsv,.txt,.pdf,text/csv,application/pdf"
            className="sr-only"
            id="statement-file"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void read(f)
            }}
          />
          <Button variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
            <FileArrowUp size={16} aria-hidden />
            {busy ? 'Reading…' : 'Choose a statement file'}
          </Button>
        </div>
      )}

      {pending && (
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (password) void read(pending, password)
          }}
        >
          <label className="grid gap-1 text-[13px] font-medium">
            This PDF is password protected
            <input
              type="password"
              autoComplete="off"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${field} w-56`}
              placeholder="PDF password"
            />
          </label>
          <Button type="submit" disabled={busy || !password}>
            Open
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setPending(null)
              setPassword('')
              setError(null)
            }}
          >
            Cancel
          </Button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-3 text-[13px] text-bad">
          {error}
        </p>
      )}

      {rows && (
        <div className="mt-4">
          <p className="text-[13px]" role="status">
            <b>{rows.length}</b> {rows.length === 1 ? 'row' : 'rows'} found in {fileName}.
            {dupes > 0 && ` ${dupes} already in Kept and turned off.`}
            {moved > 0 &&
              ` ${moved} ${moved === 1 ? 'looks' : 'look'} like a card bill or a transfer between your own accounts and ${moved === 1 ? 'is' : 'are'} turned off, so the same money is not counted twice.`}
            {needCheck > 0 &&
              ` ${needCheck} ${needCheck === 1 ? 'needs' : 'need'} a check: the file did not say if money went out or came in.`}
            {skipped > 0 && ` ${skipped} ${skipped === 1 ? 'line was' : 'lines were'} skipped.`}
          </p>
          <ul className="mt-3 max-h-[420px] divide-y divide-grid overflow-auto rounded-ctl border border-ring">
            {rows.map((r) => (
              <li key={r.id} className={`grid gap-2 p-3 ${r.on ? '' : 'opacity-55'}`}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Include ${r.payee}`}
                    checked={r.on}
                    onChange={(e) => patch(r.id, { on: e.target.checked })}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13.5px] font-medium">{r.payee}</div>
                    <div className="text-xs text-ink-2">
                      {dayLabel(r.occurredOn, today)}
                      {r.duplicate && ' · already in Kept'}
                      {r.moves && !r.duplicate && ' · looks like a card bill or own transfer'}
                      {r.uncertain && ' · check direction'}
                    </div>
                  </div>
                  <div
                    className={`tabular text-[13.5px] font-medium ${r.kind === 'income' ? 'text-good' : 'text-bad'}`}
                  >
                    {formatINR(r.kind === 'income' ? r.amountPaise : -r.amountPaise, {
                      signed: true,
                    })}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-[54px]">
                  <button
                    type="button"
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-ctl border border-ctl bg-surface px-2 text-xs font-medium"
                    onClick={() =>
                      patch(r.id, {
                        kind: r.kind === 'expense' ? 'income' : 'expense',
                        uncertain: false,
                      })
                    }
                    aria-label={`Switch ${r.payee} between expense and income`}
                  >
                    <ArrowsLeftRight size={13} aria-hidden />
                    {r.kind === 'expense' ? 'Expense' : 'Income'}
                  </button>
                  {r.kind === 'expense' && (
                    <select
                      aria-label={`Category for ${r.payee}`}
                      value={r.categoryId ?? ''}
                      onChange={(e) =>
                        patch(r.id, {
                          categoryId: e.target.value || null,
                          categorySource: e.target.value ? 'user' : null,
                        })
                      }
                      className={field}
                    >
                      <option value="">Needs a category</option>
                      {active.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button onClick={() => void save()} disabled={busy || chosen.length === 0}>
              {busy
                ? 'Saving…'
                : `Add ${chosen.length} ${chosen.length === 1 ? 'entry' : 'entries'}`}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setRows(null)
                setError(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
