import { useEffect, useRef, useState } from 'react'

/** True when the person asked their system for less motion. */
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Animations are skipped for reduced motion and in tests, so results show up immediately. */
export const motionOff = () => prefersReducedMotion() || import.meta.env.MODE === 'test'

/** A short pause so a "Saved" check can be seen before a dialog closes. */
export const afterSaveBeat = () =>
  motionOff() ? Promise.resolve() : new Promise<void>((resolve) => setTimeout(resolve, 600))

/** Rolls a number from its old value to the new one. Returns the target at once when motion is off. */
export function useCountUp(target: number, ms = 450): number {
  const [shown, setShown] = useState(() => (motionOff() ? target : 0))
  const from = useRef(shown)
  useEffect(() => {
    if (motionOff()) return
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / ms)
      const eased = 1 - Math.pow(1 - p, 3)
      from.current = a + (target - a) * eased
      setShown(from.current)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return motionOff() ? target : shown
}

/**
 * Ids that appeared since the last render, for a moment. The first load and big swaps (such as
 * changing month) are ignored so only a row you just added is highlighted.
 */
export function useFreshIds(ids: string[]): Set<string> {
  const seen = useRef<Set<string> | null>(null)
  const [fresh, setFresh] = useState<Set<string>>(() => new Set())
  const key = ids.join(',')
  useEffect(() => {
    const prev = seen.current
    seen.current = new Set(ids)
    if (!prev || prev.size === 0 || motionOff()) return
    const added = ids.filter((id) => !prev.has(id))
    const kept = ids.length - added.length
    if (added.length === 0 || added.length > 3 || kept === 0) return
    const show = setTimeout(() => setFresh(new Set(added)), 0)
    const hide = setTimeout(() => setFresh(new Set()), 1800)
    return () => {
      clearTimeout(show)
      clearTimeout(hide)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return fresh
}
