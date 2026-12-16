import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { asTransaction, flushOutbox, readOutbox, withOutbox, withQueued } from './outbox'
import { createDemoStore } from './demoStore'
import type { Store } from './store'

const setOnline = (v: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(v)
const lunch = { kind: 'expense' as const, amountPaise: 28000, occurredOn: '2026-12-16' }
const failing = (code: string) =>
  vi.fn(() => Promise.reject(Object.assign(new Error('nope'), { code })))

/** A stand-in for the server that records what reaches it. */
function server(add?: Store['addTransaction']) {
  const sent: string[] = []
  const store: Store = {
    ...createDemoStore(),
    addTransaction:
      add ??
      (async (t) => {
        sent.push(t.id!)
        return { ...asTransaction({ id: t.id!, txn: t, error: null }), unsynced: false }
      }),
  }
  return { store, sent }
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('adding offline', () => {
  it('holds the entry on the device, then sends it once', async () => {
    const { store, sent } = server()
    setOnline(false)
    const added = await withOutbox(store, 'me').addTransaction(lunch)
    expect(added.unsynced).toBe(true)
    expect(sent).toEqual([])

    setOnline(true)
    await flushOutbox('me', store, new QueryClient())
    await flushOutbox('me', store, new QueryClient())
    expect(sent).toEqual([added.id])
    expect(readOutbox('me').entries).toEqual([])
  })

  it('keeps the entry when the connection fails, and drops it if it had already arrived', async () => {
    setOnline(true)
    const down = server(failing(''))
    await withOutbox(down.store, 'me').addTransaction(lunch)
    await flushOutbox('me', down.store, new QueryClient())
    expect(readOutbox('me').entries).toHaveLength(1)

    await flushOutbox('me', server(failing('23505')).store, new QueryClient())
    expect(readOutbox('me').entries).toEqual([])
  })

  it('keeps a refused entry with the reason instead of losing it', async () => {
    setOnline(false)
    await withOutbox(server().store, 'me').addTransaction(lunch)
    setOnline(true)
    await flushOutbox('me', server(failing('23503')).store, new QueryClient())
    expect(readOutbox('me').entries[0].error).toBe('nope')
  })

  it('reports a refusal straight away when online', async () => {
    setOnline(true)
    const no = server(failing('23514'))
    await expect(withOutbox(no.store, 'me').addTransaction(lunch)).rejects.toThrow('nope')
    expect(readOutbox('me').entries).toEqual([])
  })

  it('lets a waiting entry be edited, deleted and undone with no connection', async () => {
    setOnline(false)
    const store = withOutbox(server().store, 'me')
    const added = await store.addTransaction(lunch)
    await store.updateTransaction(added.id, { amountPaise: 30000 })
    expect(readOutbox('me').entries[0].txn.amountPaise).toBe(30000)
    await store.deleteTransaction(added.id)
    expect(readOutbox('me').entries).toEqual([])
    await store.restoreTransaction(added)
    expect(readOutbox('me').entries).toHaveLength(1)
  })

  it('shows waiting entries only inside the asked dates, without doubling sent ones', () => {
    const queued = [
      { id: 'a', txn: lunch, error: null },
      { id: 'b', txn: { ...lunch, occurredOn: '2026-11-30' }, error: null },
    ]
    const sentAlready = asTransaction(queued[0])
    expect(withQueued([], queued, '2026-12-01', '2026-12-31').map((t) => t.id)).toEqual(['a'])
    expect(withQueued([sentAlready], queued, '2026-12-01', '2026-12-31')).toHaveLength(1)
  })

  it('keeps each person’s waiting entries apart', async () => {
    setOnline(false)
    await withOutbox(server().store, 'me').addTransaction(lunch)
    expect(readOutbox('you').entries).toEqual([])
  })
})
