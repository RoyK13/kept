import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Public by design. The help chat sends it so its server can check the sign-in. */
export const supabaseAnonKey = anonKey

/** Null when no backend is configured; the app then offers the demo only. */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null
