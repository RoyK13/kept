import { useEffect, useState } from 'react'
import { toISO, type ISODate } from '@/lib/finance/dates'

/** Today's calendar day. Updates itself at midnight so a tab left open does not go stale. */
export function useToday(): ISODate {
  const [today, setToday] = useState(() => toISO(new Date()))
  useEffect(() => {
    const id = window.setInterval(() => setToday(toISO(new Date())), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return today
}
