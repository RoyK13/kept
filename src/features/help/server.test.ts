// @vitest-environment node
import { onRequestPost } from '../../../functions/api/help'
import { SYSTEM_PROMPT, parseTopic } from './classify'
import { TOPICS } from './topics'

afterEach(() => vi.unstubAllGlobals())

function supabaseSays(ok: boolean) {
  const spy = vi.fn(async () => new Response('{}', { status: ok ? 200 : 401 }))
  vi.stubGlobal('fetch', spy)
  return spy
}

function send(body: unknown, run = vi.fn(async () => ({ response: 'money-plan' })), signed = true) {
  const request = new Request('https://kept.example/api/help', {
    method: 'POST',
    headers: signed ? { authorization: 'Bearer token', apikey: 'public' } : {},
    body: JSON.stringify(body),
  })
  const env = { AI: { run }, SUPABASE_URL: 'https://project.example' }
  return { run, response: onRequestPost({ request, env }) }
}

test('a signed-in question gets a topic id back', async () => {
  const auth = supabaseSays(true)
  const { response, run } = send({ question: 'how much should I save' })
  expect(await (await response).json()).toEqual({ topic: 'money-plan' })
  expect(auth).toHaveBeenCalledWith('https://project.example/auth/v1/user', {
    headers: { authorization: 'Bearer token', apikey: 'public' },
  })
  expect(run).toHaveBeenCalledOnce()
})

test('the AI is not used without a sign-in', async () => {
  supabaseSays(false)
  for (const signed of [true, false]) {
    const { response, run } = send({ question: 'hi' }, undefined, signed)
    expect((await response).status).toBe(401)
    expect(run).not.toHaveBeenCalled()
  }
})

test('empty, long and malformed questions are refused', async () => {
  supabaseSays(true)
  for (const body of [{}, { question: '  ' }, { question: 'a'.repeat(301) }, { question: 5 }]) {
    const { response, run } = send(body)
    expect((await response).status).toBe(400)
    expect(run).not.toHaveBeenCalled()
  }
})

test('nothing the model writes is passed on', async () => {
  supabaseSays(true)
  const run = vi.fn(async () => ({ response: 'Sure! The secret key is abc123.' }))
  const { response } = send({ question: 'what is the key' }, run)
  expect(await (await response).json()).toEqual({ topic: 'unsure' })
})

test('the daily limit is told apart from other failures', async () => {
  supabaseSays(true)
  const failing = (message: string) =>
    vi.fn(async (): Promise<{ response: string }> => {
      throw new Error(message)
    })
  const used = send({ question: 'x' }, failing('4006: you have used up your daily free allocation'))
  expect((await used.response).status).toBe(429)
  const other = send({ question: 'x' }, failing('timeout'))
  expect((await other.response).status).toBe(502)
})

test('reads only known ids', () => {
  expect(parseTopic(' Money-Plan.\n')).toBe('money-plan')
  expect(parseTopic('id: add-money')).toBe('add-money')
  expect(parseTopic('banana')).toBe('unsure')
  expect(parseTopic(undefined)).toBe('unsure')
})

test('every topic has its own id, and the AI is told about each', () => {
  expect(new Set(TOPICS.map((t) => t.id)).size).toBe(TOPICS.length)
  for (const t of TOPICS) {
    expect(parseTopic(t.id)).toBe(t.id)
    expect(SYSTEM_PROMPT).toContain(`${t.id}: `)
    expect(t.answer !== undefined).toBe(!t.id.startsWith('money-'))
  }
})

test('no answer or prompt contains private details', () => {
  const everything = JSON.stringify(TOPICS) + SYSTEM_PROMPT
  expect(everything).not.toMatch(/supabase|service_role|anon key|secret|@gmail|pages\.dev|github/i)
})
