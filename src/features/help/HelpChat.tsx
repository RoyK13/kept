import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ChatCircleDots } from '@phosphor-icons/react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Segmented } from '@/components/ui/Segmented'
import {
  useBills,
  useBudgets,
  useCategories,
  useMonthRow,
  useRecentTransactions,
  useSettings,
} from '@/data/hooks'
import { buildDashboard } from '@/features/overview/buildDashboard'
import { addMonths, monthStart } from '@/lib/finance/dates'
import { useToday } from '@/lib/useToday'
import { cn } from '@/lib/cn'
import { askHelp, type AskProblem } from './askHelp'
import { MAX_QUESTION } from './classify'
import {
  DEFAULT_SAVE_PERCENT,
  SAVE_PERCENTS,
  moneyAnswer,
  percentIn,
  type Answer,
  type MoneyFacts,
} from './money'
import { TOPICS, topicById } from './topics'

type Turn = { id: number; question: string; topic?: string; problem?: AskProblem }

const PERCENT_KEY = 'kept-save-percent'

const PROBLEMS: Record<AskProblem, string> = {
  signin: 'Typed questions need you to be signed in. Pick a question from the list instead.',
  offline: 'Typed questions need internet. The questions in the list still work.',
  limit:
    "Today's free limit for typed questions is used up. Try again tomorrow, or pick from the list.",
  unavailable: 'I could not read that just now. Try again, or pick from the list.',
}

const STARTERS = ['money-plan', 'money-today', 'money-bills', 'add-money', 'add-expense']

/** The Ask AI button and its chat. The conversation lasts until the app is closed and is never saved. */
export function HelpChat({ className }: { className?: string }) {
  const [open, setOpen] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={cn(
          'inline-flex h-11 items-center gap-2 rounded-ctl border border-ctl bg-surface px-3.5 text-[13.5px] font-semibold text-ink shadow-lg',
          className,
        )}
      >
        <ChatCircleDots size={20} aria-hidden />
        Ask AI
      </button>
      {/* Rendered only while open, so nothing is loaded until someone asks. */}
      {open && <Chat turns={turns} setTurns={setTurns} onClose={() => setOpen(false)} />}
    </>
  )
}

/** The person's figures for this month, or null until they have all loaded. */
function useMoneyFacts(): MoneyFacts | null {
  const today = useToday()
  const month = monthStart(today)
  const settings = useSettings().data
  const categories = useCategories().data
  const txns = useRecentTransactions(today).data
  const monthRow = useMonthRow(month).data
  const budgets = useBudgets(month).data
  const prevBudgets = useBudgets(addMonths(month, -1)).data
  const bills = useBills().data
  if (!settings || !categories || !txns || !monthRow || !budgets || !prevBudgets || !bills)
    return null
  const dashboard = buildDashboard({
    today,
    settings,
    categories,
    txns,
    month: monthRow,
    budgets,
    prevBudgets,
    bills,
  })
  return { today, settings, month: monthRow, txns, bills, dashboard }
}

function Chat({
  turns,
  setTurns,
  onClose,
}: {
  turns: Turn[]
  setTurns: (fn: (t: Turn[]) => Turn[]) => void
  onClose: () => void
}) {
  const facts = useMoneyFacts()
  const [text, setText] = useState('')
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [percent, setPercent] = useState(
    () => Number(localStorage.getItem(PERCENT_KEY)) || DEFAULT_SAVE_PERCENT,
  )
  const log = useRef<HTMLDivElement>(null)

  // Show the newest question at the top, so a long answer reads from its start.
  const last = turns.at(-1)
  useEffect(() => {
    const box = log.current
    const newest = box?.querySelector<HTMLElement>('[data-turn]:last-of-type')
    if (box && newest) box.scrollTop = newest.offsetTop
  }, [last?.id, last?.topic, last?.problem])

  function choosePercent(n: number) {
    setPercent(n)
    localStorage.setItem(PERCENT_KEY, String(n))
  }

  function add(turn: Omit<Turn, 'id'>) {
    const id = (turns.at(-1)?.id ?? 0) + 1
    setTurns((t) => [...t, { ...turn, id }])
    setAll(false)
    return id
  }

  async function ask(e: FormEvent) {
    e.preventDefault()
    const question = text.trim()
    if (!question || busy) return
    const typedPercent = percentIn(question)
    if (typedPercent) choosePercent(typedPercent)
    setText('')
    setBusy(true)
    const id = add({ question })
    const result = await askHelp(question)
    setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...result } : x)))
    setBusy(false)
  }

  const listed = TOPICS.filter((t) => !t.hidden && (all || STARTERS.includes(t.id)))

  return (
    <Dialog open onClose={onClose} title="Ask AI" closeButton>
      <div
        ref={log}
        aria-live="polite"
        className="relative -mr-2 grid max-h-[52dvh] content-start gap-4 overflow-y-auto pr-2"
      >
        {turns.length === 0 && (
          <p className="text-[13.5px] text-ink-2">
            Ask how to use Kept, or about your money this month.
          </p>
        )}
        {turns.map((t) => (
          <div key={t.id} data-turn className="grid gap-2">
            <p className="max-w-[85%] justify-self-end rounded-ctl bg-track px-3 py-2 text-[13.5px]">
              {t.question}
            </p>
            {t.problem ? (
              <p className="text-[13.5px]">{PROBLEMS[t.problem]}</p>
            ) : t.topic ? (
              <Reply
                topic={t.topic}
                facts={facts}
                percent={percent}
                onPercent={choosePercent}
                onClose={onClose}
              />
            ) : (
              <p className="text-[13.5px] text-ink-2">Reading your question.</p>
            )}
          </div>
        ))}

        <div>
          <ul className="grid gap-1.5" aria-label="Questions">
            {listed.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => add({ question: t.question, topic: t.id })}
                  className="w-full rounded-ctl border border-ring px-3 py-2 text-left text-[13px] font-medium hover:bg-hover"
                >
                  {t.question}
                </button>
              </li>
            ))}
          </ul>
          <Button variant="ghost" className="mt-1.5" onClick={() => setAll((a) => !a)}>
            {all ? 'Fewer questions' : 'All questions'}
          </Button>
        </div>
      </div>

      <form onSubmit={ask} className="mt-3 flex gap-2">
        <input
          aria-label="Your question"
          placeholder="Type a question"
          value={text}
          maxLength={MAX_QUESTION}
          onChange={(e) => setText(e.target.value)}
          className="h-10 min-w-0 flex-1 rounded-ctl border border-ctl bg-surface px-3 text-sm"
        />
        <Button type="submit" disabled={busy || !text.trim()}>
          Ask
        </Button>
      </form>
      <p className="mt-2 text-xs text-ink-2">
        Typed questions go to Cloudflare's AI to work out what you mean. Your figures are not sent.
        It can misread a question.
      </p>
    </Dialog>
  )
}

function Reply({
  topic,
  facts,
  percent,
  onPercent,
  onClose,
}: {
  topic: string
  facts: MoneyFacts | null
  percent: number
  onPercent: (n: number) => void
  onClose: () => void
}) {
  const found = topicById(topic) ?? topicById('unsure')!
  const answer: Answer = found.answer
    ? { lines: found.answer, link: found.link }
    : facts
      ? moneyAnswer(found.id, facts, percent)
      : { lines: ['Your figures have not loaded yet.'] }

  return (
    <div className="grid gap-2 text-[13.5px]">
      {answer.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {answer.rows && answer.rows.length > 0 && (
        <dl className="tabular rounded-ctl border border-ring px-3 py-1">
          {answer.rows.map((r, i) => (
            <div
              key={i}
              className="flex justify-between gap-3 border-b border-grid py-1.5 last:border-0"
            >
              <dt className="min-w-0 text-ink-2">{r.label}</dt>
              <dd className="shrink-0 font-medium">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {answer.choosePercent && (
        <div className="grid gap-1">
          <span className="text-xs text-ink-2">Share of income to save</span>
          <Segmented
            label="Share of income to save"
            value={String(percent)}
            onChange={(v) => onPercent(Number(v))}
            options={[...new Set([...SAVE_PERCENTS, percent])]
              .sort((a, b) => a - b)
              .map((n) => ({ value: String(n), label: `${n}%` }))}
          />
        </div>
      )}
      {answer.after?.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {answer.note && <p className="text-xs text-ink-2">{answer.note}</p>}
      {answer.link && (
        <Link
          to={answer.link.to}
          onClick={onClose}
          className="justify-self-start font-semibold underline underline-offset-[3px]"
        >
          {answer.link.label}
        </Link>
      )}
    </div>
  )
}
