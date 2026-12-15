import type { ISODate } from './dates'
import type { Paise } from './money'

export type GoalInput = {
  targetPaise: Paise
  savedPaise: Paise
  targetDate: ISODate | null
}

export type GoalState =
  | { kind: 'reached' }
  /** No date set: there is nothing to divide by. */
  | { kind: 'open'; leftPaise: Paise }
  /** The date has passed and the goal is not reached. */
  | { kind: 'late'; leftPaise: Paise }
  | { kind: 'dated'; leftPaise: Paise; months: number; perMonthPaise: Paise }

const ceilRupee = (p: Paise): Paise => Math.ceil(p / 100) * 100

/**
 * The months from today's month to the target month, counting both. A goal dated this month has 1 month:
 * you can still save during it. Day of month is ignored, so the answer does not jump around.
 */
export function monthsToGoal(today: ISODate, target: ISODate): number {
  const diff =
    (Number(target.slice(0, 4)) - Number(today.slice(0, 4))) * 12 +
    Number(target.slice(5, 7)) -
    Number(today.slice(5, 7))
  return diff + 1
}

export function goalState(g: GoalInput, today: ISODate): GoalState {
  const leftPaise = g.targetPaise - g.savedPaise
  if (leftPaise <= 0) return { kind: 'reached' }
  if (!g.targetDate) return { kind: 'open', leftPaise }
  // A date earlier than today's date counts as late, even if it is in the current month.
  if (g.targetDate < today) return { kind: 'late', leftPaise }
  const months = monthsToGoal(today, g.targetDate)
  return { kind: 'dated', leftPaise, months, perMonthPaise: ceilRupee(leftPaise / months) }
}

/** What all dated goals still need each month. Late and open goals have no monthly figure, so they add nothing. */
export function monthlyNeed(goals: GoalInput[], today: ISODate): Paise {
  return goals.reduce((a, g) => {
    const s = goalState(g, today)
    return a + (s.kind === 'dated' ? s.perMonthPaise : 0)
  }, 0)
}

export function goalPercent(g: Pick<GoalInput, 'targetPaise' | 'savedPaise'>): number {
  if (g.targetPaise <= 0) return 0
  return Math.max(0, Math.min(100, Math.floor((g.savedPaise / g.targetPaise) * 100)))
}
