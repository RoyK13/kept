import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabaseClient'
import { createSupabaseStore } from './supabaseStore'
import { createDemoStore } from './demoStore'
import { readOnlyWhenOffline } from './offline'
import {
  clearOfflineCache,
  forgetStoredSession,
  hasStoredSession,
  savedOwner,
  setCacheOwner,
} from './offlineCache'
import type { Store } from './store'

type Mode = 'loading' | 'signedOut' | 'demo' | 'user'

type Ctx = {
  mode: Mode
  store: Store | null
  /** Changes when the data source changes so cached queries are not reused across users. */
  storeKey: string
  backendConfigured: boolean
  signIn(email: string, password: string): Promise<string | null>
  signUp(email: string, password: string): Promise<string | null>
  /** Redirects to Google; the session is picked up when the browser comes back. */
  signInWithGoogle(): Promise<string | null>
  signOut(): Promise<void>
  startDemo(): void
}

const AppDataCtx = createContext<Ctx | null>(null)

const DEMO_FLAG = 'kept-demo'
let demoStore: Store | null = null
const getDemoStore = () => (demoStore ??= createDemoStore())

export function AppDataProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)
  const [demo, setDemo] = useState(() => sessionStorage.getItem(DEMO_FLAG) === '1')
  /** Set when sign-in cannot be checked (no internet) and this device has that user's saved figures. */
  const [offlineUserId, setOfflineUserId] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    let alive = true
    const openSavedCopy = () => {
      const owner = savedOwner()
      if (!alive || !owner || !hasStoredSession()) return
      setOfflineUserId(owner)
      setReady(true)
    }
    const forget = () => {
      setOfflineUserId(null)
      clearOfflineCache()
    }
    // Checking an expired sign-in can hang for a long time without a connection.
    if (!navigator.onLine) openSavedCopy()
    const slow = window.setTimeout(openSavedCopy, 4000)

    supabase.auth.getSession().then(({ data, error }) => {
      window.clearTimeout(slow)
      if (!alive) return
      if (data.session) setSession(data.session)
      else if (error && (!navigator.onLine || error.name === 'AuthRetryableFetchError'))
        openSavedCopy()
      else forget()
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (s) setSession(s)
      else if (event === 'SIGNED_OUT') {
        forget()
        setSession(null)
        qc.clear()
      }
    })
    return () => {
      alive = false
      window.clearTimeout(slow)
      sub.subscription.unsubscribe()
    }
  }, [qc])

  const userId = session?.user.id ?? offlineUserId

  useEffect(() => {
    if (userId) setCacheOwner(userId)
  }, [userId])

  const store = useMemo<Store | null>(() => {
    if (userId && supabase) return readOnlyWhenOffline(createSupabaseStore(supabase, userId))
    if (demo) return getDemoStore()
    return null
  }, [userId, demo])

  const mode: Mode = !ready ? 'loading' : userId ? 'user' : demo ? 'demo' : 'signedOut'
  const storeKey = userId ? `user:${userId}` : demo ? 'demo' : 'none'

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase)
      return 'Sign-in needs a backend. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.'
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return error ? error.message : null
  }, [])

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase)
      return 'Sign-up needs a backend. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.'
    const { error } = await supabase.auth.signUp({ email, password })
    return error ? error.message : null
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!supabase)
      return 'Sign-in needs a backend. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.'
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    return error ? error.message : null
  }, [])

  const signOut = useCallback(async () => {
    sessionStorage.removeItem(DEMO_FLAG)
    demoStore = null
    setDemo(false)
    // Erase the saved figures first, so they are gone even if the rest fails.
    clearOfflineCache()
    setOfflineUserId(null)
    if (supabase) {
      if (navigator.onLine) await supabase.auth.signOut()
      else {
        forgetStoredSession()
        setSession(null)
      }
    }
    qc.clear()
  }, [qc])

  const startDemo = useCallback(() => {
    demoStore = null
    sessionStorage.setItem(DEMO_FLAG, '1')
    qc.clear()
    setDemo(true)
  }, [qc])

  const value = useMemo<Ctx>(
    () => ({
      mode,
      store,
      storeKey,
      backendConfigured: !!supabase,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
      startDemo,
    }),
    [mode, store, storeKey, signIn, signUp, signInWithGoogle, signOut, startDemo],
  )
  return <AppDataCtx.Provider value={value}>{children}</AppDataCtx.Provider>
}

export function useAppData(): Ctx {
  const v = useContext(AppDataCtx)
  if (!v) throw new Error('useAppData must be used inside AppDataProvider')
  return v
}

export function useStore(): Store {
  const { store } = useAppData()
  if (!store) throw new Error('No data source: sign in or start the demo first')
  return store
}
