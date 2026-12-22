import { supabase, supabaseAnonKey } from '@/data/supabaseClient'
import { topicById } from './topics'

export type AskProblem = 'signin' | 'offline' | 'limit' | 'unavailable'
export type AskResult = { topic: string } | { problem: AskProblem }

/** Sends the typed question, and nothing about the person's money, to find out what it is about. */
export async function askHelp(question: string): Promise<AskResult> {
  if (!navigator.onLine) return { problem: 'offline' }
  const session = supabase ? (await supabase.auth.getSession()).data.session : null
  if (!session || !supabaseAnonKey) return { problem: 'signin' }
  try {
    const res = await fetch('/api/help', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${session.access_token}`,
        apikey: supabaseAnonKey,
      },
      body: JSON.stringify({ question }),
      signal: AbortSignal.timeout(15000),
    })
    if (res.status === 429) return { problem: 'limit' }
    if (res.status === 401) return { problem: 'signin' }
    const body = (await res.json()) as { topic?: unknown }
    if (res.ok && typeof body.topic === 'string' && topicById(body.topic))
      return { topic: body.topic }
    return { problem: 'unavailable' }
  } catch {
    return { problem: 'unavailable' }
  }
}
