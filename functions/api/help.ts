/**
 * POST /api/help, run by Cloudflare Pages. Takes a typed question from a signed-in person and returns
 * the id of the help topic it is about. It reads no database, and the AI's own words are never returned.
 */
import { MAX_QUESTION, SYSTEM_PROMPT, parseTopic } from '../../src/features/help/classify.ts'

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'

type Env = {
  /** The Workers AI binding declared in wrangler.toml. */
  AI: { run(model: string, input: unknown): Promise<{ response?: unknown }> }
  SUPABASE_URL: string
}

const reply = (status: number, body: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

/** Asks Supabase whether the token belongs to a signed-in person. */
async function signedIn(request: Request, env: Env): Promise<boolean> {
  const authorization = request.headers.get('authorization')
  const apikey = request.headers.get('apikey')
  if (!authorization?.startsWith('Bearer ') || !apikey) return false
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { authorization, apikey },
  })
  return res.ok
}

export async function onRequestPost({ request, env }: { request: Request; env: Env }) {
  let question: string
  try {
    if (!(await signedIn(request, env))) return reply(401, { error: 'signin' })
    const body = (await request.json()) as { question?: unknown }
    question = typeof body.question === 'string' ? body.question.trim() : ''
  } catch {
    return reply(400, { error: 'bad-request' })
  }
  if (!question || question.length > MAX_QUESTION) return reply(400, { error: 'bad-request' })

  try {
    const out = await env.AI.run(MODEL, {
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: question },
      ],
      max_tokens: 12,
      temperature: 0,
    })
    return reply(200, { topic: parseTopic(out.response) })
  } catch (e) {
    // The question is deliberately not logged.
    const usedUp = /allocation|neurons|4006/i.test(e instanceof Error ? e.message : '')
    return usedUp ? reply(429, { error: 'limit' }) : reply(502, { error: 'unavailable' })
  }
}
