import { useSyncExternalStore } from 'react'
import { getThemePref, setThemePref, type ThemePref } from './theme'

function subscribe(cb: () => void) {
  window.addEventListener('kept-theme-change', cb)
  const mq = matchMedia('(prefers-color-scheme: dark)')
  const onSystem = () => getThemePref() === 'auto' && setThemePref('auto')
  mq.addEventListener('change', onSystem)
  return () => {
    window.removeEventListener('kept-theme-change', cb)
    mq.removeEventListener('change', onSystem)
  }
}

export function useTheme(): [ThemePref, (p: ThemePref) => void] {
  const pref = useSyncExternalStore(subscribe, getThemePref, () => 'auto' as ThemePref)
  return [pref, setThemePref]
}
