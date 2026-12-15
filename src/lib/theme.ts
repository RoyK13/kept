export type ThemePref = 'light' | 'dark' | 'auto'

const KEY = 'kept-theme'

export function getThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' || v === 'auto' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

export function resolveTheme(pref: ThemePref): 'light' | 'dark' {
  if (pref === 'auto') return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  return pref
}

export function applyTheme(pref: ThemePref) {
  document.documentElement.dataset.theme = resolveTheme(pref)
}

export function setThemePref(pref: ThemePref) {
  try {
    localStorage.setItem(KEY, pref)
  } catch {
    /* storage unavailable: theme still applies for this visit */
  }
  applyTheme(pref)
  window.dispatchEvent(new Event('kept-theme-change'))
}
