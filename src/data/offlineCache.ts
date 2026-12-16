import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query'

/**
 * A copy of the last loaded figures, kept on this device so they can be viewed with no internet.
 * It belongs to one signed-in user and is erased when they sign out. Demo data is never saved.
 */
const KEY = 'kept-offline-v1'
/** Supabase's own saved sign-in, for example sb-abcd-auth-token. */
const SESSION_KEY = /^sb-.+-auth-token$/

type Snapshot = { owner: string; state: DehydratedState }

let owner: string | null = null

function read(): Snapshot | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Snapshot | null
    return v && typeof v.owner === 'string' && v.state ? v : null
  } catch {
    return null
  }
}

export const savedOwner = () => read()?.owner ?? null

export function hasStoredSession(): boolean {
  return Object.keys(localStorage).some((k) => SESSION_KEY.test(k))
}

/** Used to sign out with no internet, when Supabase cannot be asked to do it. */
export function forgetStoredSession() {
  for (const k of Object.keys(localStorage)) if (SESSION_KEY.test(k)) localStorage.removeItem(k)
}

export function clearOfflineCache() {
  owner = null
  localStorage.removeItem(KEY)
}

export function setCacheOwner(userId: string | null) {
  if (userId && savedOwner() && savedOwner() !== userId) localStorage.removeItem(KEY)
  owner = userId
}

export function restoreOfflineCache(qc: QueryClient) {
  const saved = read()
  if (!saved) return
  // No saved sign-in means nobody should see the saved figures.
  if (!hasStoredSession()) return clearOfflineCache()
  owner = saved.owner
  hydrate(qc, saved.state)
}

export function saveOfflineCache(qc: QueryClient) {
  if (!owner) return
  const mine = `user:${owner}`
  const state = dehydrate(qc, {
    shouldDehydrateQuery: (q) =>
      q.state.data !== undefined && (q.queryKey[0] === mine || q.queryKey[0] === 'fd-rates'),
  })
  if (state.queries.length === 0) return
  // A failed refresh keeps the older figures, so save them as figures and not as an error.
  for (const q of state.queries) {
    Object.assign(q.state, { status: 'success', error: null, fetchStatus: 'idle' })
  }
  try {
    localStorage.setItem(KEY, JSON.stringify({ owner, state } satisfies Snapshot))
  } catch {
    // Storage full or blocked: offline viewing is a convenience, so carry on without it.
  }
}

export function startOfflineCache(qc: QueryClient) {
  let timer = 0
  qc.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return
    window.clearTimeout(timer)
    timer = window.setTimeout(() => saveOfflineCache(qc), 500)
  })
  window.addEventListener('pagehide', () => saveOfflineCache(qc))
}
