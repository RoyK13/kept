import { useState } from 'react'
import { useActions, useGoals } from '@/data/hooks'
import type { Goal } from '@/data/types'
import { Button } from '@/components/ui/Button'
import { Card, CardTitle } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { goalPercent, goalState, monthlyNeed } from '@/lib/finance/goals'
import { formatINR, rupeesToPaise, type Paise } from '@/lib/finance/money'
import { parseRupees } from '@/lib/format'
import { useToday } from '@/lib/useToday'

const field = 'h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const dateLabel = (iso: string) =>
  `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`

export function GoalsCard({ setAsidePaise }: { setAsidePaise: Paise }) {
  const goals = useGoals()
  const today = useToday()
  const { addGoal } = useActions()
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [saved, setSaved] = useState('')
  const [date, setDate] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  const targetVal = parseRupees(target)
  const savedVal = saved.trim() === '' ? 0 : parseRupees(saved)
  const ok =
    name.trim().length > 0 &&
    name.trim().length <= 60 &&
    !!targetVal &&
    savedVal !== null &&
    (date === '' || date >= today)

  async function add() {
    if (!ok || !targetVal || savedVal === null) return
    setBusy(true)
    setFailed(false)
    try {
      await addGoal({
        name: name.trim(),
        targetPaise: rupeesToPaise(targetVal),
        savedPaise: rupeesToPaise(savedVal),
        targetDate: date || null,
      })
      setName('')
      setTarget('')
      setSaved('')
      setDate('')
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const list = goals.data ?? []
  const need = monthlyNeed(list, today)

  return (
    <Card>
      <CardTitle>Savings goals</CardTitle>
      <p className="mt-1 text-[13px] text-ink-2">
        Something you are saving for, like a trip or an emergency fund. Kept shows how much to put
        away each month to reach it by your date. It does not move any money.
      </p>

      {goals.isError && !goals.data ? (
        <p role="alert" className="mt-3 text-[13px] font-medium text-bad">
          Goals could not be loaded. If you have not run supabase/goals.sql in your database yet,
          that is why.
        </p>
      ) : goals.isLoading ? null : list.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            title="No goals yet"
            body="Add one below with the amount you want and, if you have one, a date."
          />
        </div>
      ) : (
        <>
          {need > 0 && (
            <p className="mt-3 text-[13.5px]">
              Your goals need about <b>{formatINR(need)}</b> a month.{' '}
              {setAsidePaise >= need
                ? `You set aside ${formatINR(setAsidePaise)} a month, which covers it.`
                : `You set aside ${formatINR(setAsidePaise)} a month in Settings. Raise it to ${formatINR(need)} to keep up.`}
            </p>
          )}
          <ul className="mt-2">
            {list.map((g) => (
              <GoalRow key={g.id} goal={g} today={today} />
            ))}
          </ul>
        </>
      )}

      <form
        className="mt-4 grid gap-2 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          void add()
        }}
      >
        <input
          aria-label="Goal name"
          className={`${field} sm:col-span-2`}
          placeholder="Goal, e.g. Emergency fund"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label="Target amount"
          inputMode="decimal"
          className={field}
          placeholder="₹ target"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
        />
        <input
          aria-label="Already saved"
          inputMode="decimal"
          className={field}
          placeholder="₹ already saved (optional)"
          value={saved}
          onChange={(e) => setSaved(e.target.value)}
        />
        <label className="grid gap-1 text-xs text-ink-2 sm:col-span-2">
          Reach it by (optional)
          <input
            type="date"
            aria-label="Reach it by"
            className={`${field} text-ink`}
            min={today}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={!ok || busy}>
            Add goal
          </Button>
        </div>
        {failed && (
          <p role="alert" className="text-[13px] font-medium text-bad sm:col-span-2">
            That did not save. If you have not run supabase/goals.sql in your database yet, that is
            why.
          </p>
        )}
      </form>
    </Card>
  )
}

function GoalRow({ goal, today }: { goal: Goal; today: string }) {
  const { updateGoal, deleteGoal } = useActions()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [failed, setFailed] = useState(false)
  const state = goalState(goal, today)
  const pct = goalPercent(goal)
  const amountVal = parseRupees(amount)

  async function change(sign: 1 | -1) {
    if (!amountVal) return
    setFailed(false)
    try {
      const next = Math.max(0, goal.savedPaise + sign * rupeesToPaise(amountVal))
      await updateGoal(goal.id, { savedPaise: next })
      setAmount('')
      setOpen(false)
    } catch {
      setFailed(true)
    }
  }

  const line =
    state.kind === 'reached'
      ? 'Reached'
      : state.kind === 'open'
        ? `${formatINR(state.leftPaise)} to go. No date set.`
        : state.kind === 'late'
          ? `${formatINR(state.leftPaise)} to go. The date, ${dateLabel(goal.targetDate!)}, has passed.`
          : `${formatINR(state.perMonthPaise)} a month for ${state.months} ${state.months === 1 ? 'month' : 'months'}, to reach it by ${dateLabel(goal.targetDate!)}.`

  return (
    <li className="grid gap-2 border-b border-grid py-3 last:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[13.5px] font-medium">{goal.name}</span>
        <span className="tabular shrink-0 text-[13px]">
          {formatINR(goal.savedPaise)}{' '}
          <span className="text-ink-2">of {formatINR(goal.targetPaise)}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={`${goal.name} progress`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-2 overflow-hidden rounded-[3px] bg-grid"
      >
        <div className="h-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
      </div>
      <p className={`text-xs ${state.kind === 'late' ? 'font-medium text-bad' : 'text-ink-2'}`}>
        {line}
      </p>

      {open && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void change(1)
          }}
        >
          <input
            aria-label={`Amount for ${goal.name}`}
            inputMode="decimal"
            className={`${field} w-32`}
            placeholder="₹ amount"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            autoFocus
          />
          <Button type="submit" disabled={!amountVal}>
            Add
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!amountVal}
            onClick={() => void change(-1)}
          >
            Take out
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </form>
      )}
      {failed && (
        <p role="alert" className="text-xs font-medium text-bad">
          That did not save. Try again.
        </p>
      )}

      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span>Delete this goal? The money you set aside is not affected.</span>
          <Button variant="secondary" onClick={() => void deleteGoal(goal.id)}>
            Yes, delete
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
        </div>
      ) : (
        !open && (
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setOpen(true)}>
              Update saved amount
            </Button>
            <Button
              variant="ghost"
              aria-label={`Delete ${goal.name}`}
              onClick={() => setConfirming(true)}
            >
              Delete
            </Button>
          </div>
        )
      )}
    </li>
  )
}
