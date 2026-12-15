import { useRef, useState, type FormEvent } from 'react'
import { Plus } from '@phosphor-icons/react'
import { parseQuickAdd } from '@/lib/parse/quickAdd'
import { formatINR } from '@/lib/finance/money'
import { dayLabel } from '@/lib/format'
import { useToday } from '@/lib/useToday'
import { Button } from '@/components/ui/Button'
import { resolveCategory, useSaveEntry } from './useSaveEntry'

/** Desktop: type "lunch 280 yesterday" and press Enter. */
export function QuickAddBar() {
  const today = useToday()
  const { save, categories, learned } = useSaveEntry()
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const parsed = text.trim() ? parseQuickAdd(text, today, learned) : null

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) {
      setError('Type what you spent first, for example: lunch 280')
      inputRef.current?.focus()
      return
    }
    const p = parseQuickAdd(text, today, learned)
    if (!p.ok) {
      setError(p.reason)
      return
    }
    setError(null)
    await save({
      kind: p.kind,
      amountPaise: p.amountPaise,
      occurredOn: p.occurredOn,
      categoryId: resolveCategory(p.categoryHint, categories),
      payee: p.description || null,
      categorySource: p.categorySource,
      confidence: p.confidence,
    })
    setText('')
  }

  const readAs =
    parsed && parsed.ok
      ? [
          formatINR(parsed.amountPaise),
          parsed.description || null,
          dayLabel(parsed.occurredOn, today).toLowerCase(),
          parsed.kind === 'income'
            ? 'income'
            : (categories.find((c) => c.id === resolveCategory(parsed.categoryHint, categories))
                ?.name ?? 'needs a category'),
        ]
          .filter(Boolean)
          .join(', ')
      : null

  return (
    <form
      onSubmit={submit}
      className="relative flex items-center gap-2.5"
      role="search"
      aria-label="Quick add"
    >
      <div className="flex h-10 w-80 items-center gap-2 rounded-ctl border border-ctl bg-surface px-3">
        <Plus size={16} className="shrink-0 text-ink-2" />
        <input
          ref={inputRef}
          aria-label="Add an expense or income, for example: lunch 280 yesterday"
          placeholder="lunch 280 yesterday"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setError(null)
          }}
          className="min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-ink-2"
        />
        <kbd className="rounded-md border border-ring bg-plane px-1.5 text-[11px] text-ink-2">
          Enter
        </kbd>
      </div>
      <Button type="submit">Add expense</Button>
      {(readAs || error) && (
        <p className="absolute left-0 top-full mt-1.5 text-xs text-ink-2" role="status">
          {error ?? `Read as: ${readAs}`}
        </p>
      )}
    </form>
  )
}
