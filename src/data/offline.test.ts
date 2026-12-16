import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { OFFLINE_WRITE_EVENT, OfflineError, readOnlyWhenOffline } from './offline'
import {
  clearOfflineCache,
  restoreOfflineCache,
  saveOfflineCache,
  savedOwner,
  setCacheOwner,
} from './offlineCache'
import { savedTransactions } from './hooks'
import { createDemoStore } from './demoStore'

const setOnline = (v: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(v)
const signIn = () => localStorage.setItem('sb-test-auth-token', '{}')

beforeEach(() => {
  localStorage.clear()
  clearOfflineCache()
})
afterEach(() => vi.restoreAllMocks())

describe('read only when offline', () => {
  it('refuses a change, says so, and leaves the data alone', async () => {
    const store = readOnlyWhenOffline(createDemoStore())
    const before = (await store.listCategories()).length
    const heard = vi.fn()
    window.addEventListener(OFFLINE_WRITE_EVENT, heard)
    setOnline(false)
    await expect(store.addCategory('Books')).rejects.toBeInstanceOf(OfflineError)
    expect(heard).toHaveBeenCalledOnce()
    expect((await store.listCategories()).length).toBe(before)
    window.removeEventListener(OFFLINE_WRITE_EVENT, heard)
  })

  it('allows changes when online', async () => {
    const store = readOnlyWhenOffline(createDemoStore())
    setOnline(true)
    await store.addCategory('Books')
    expect((await store.listCategories()).some((c) => c.name === 'Books')).toBe(true)
  })
})

describe('saved copy', () => {
  const filled = (owner: string) => {
    const qc = new QueryClient()
    qc.setQueryData([`user:${owner}`, 'bills'], [{ id: 'b1' }])
    qc.setQueryData(['user:someone-else', 'bills'], [{ id: 'other' }])
    qc.setQueryData(['demo', 'bills'], [{ id: 'demo' }])
    return qc
  }

  it('saves only the signed-in person and brings it back', () => {
    signIn()
    setCacheOwner('me')
    saveOfflineCache(filled('me'))
    const next = new QueryClient()
    restoreOfflineCache(next)
    expect(next.getQueryData(['user:me', 'bills'])).toEqual([{ id: 'b1' }])
    expect(next.getQueryData(['user:someone-else', 'bills'])).toBeUndefined()
    expect(next.getQueryData(['demo', 'bills'])).toBeUndefined()
  })

  it('saves nothing when nobody is signed in', () => {
    saveOfflineCache(filled('me'))
    expect(savedOwner()).toBeNull()
  })

  it('is erased, not shown, when the sign-in is gone', () => {
    signIn()
    setCacheOwner('me')
    saveOfflineCache(filled('me'))
    localStorage.removeItem('sb-test-auth-token')
    const next = new QueryClient()
    restoreOfflineCache(next)
    expect(next.getQueryData(['user:me', 'bills'])).toBeUndefined()
    expect(savedOwner()).toBeNull()
  })

  it('is dropped when a different person signs in', () => {
    signIn()
    setCacheOwner('me')
    saveOfflineCache(filled('me'))
    setCacheOwner('you')
    expect(savedOwner()).toBeNull()
  })
})

describe('saved entries on a later day', () => {
  it('answers a new date range from a wider saved one', () => {
    const qc = new QueryClient()
    qc.setQueryData(
      ['user:me', 'transactions', '2026-09-01', '2026-12-16'],
      [
        { id: 'dec', occurredOn: '2026-12-02' },
        { id: 'oct', occurredOn: '2026-10-05' },
      ],
    )
    const got = savedTransactions(qc, 'user:me', '2026-12-01', '2026-12-31')
    expect(got?.map((t) => t.id)).toEqual(['dec'])
    expect(savedTransactions(qc, 'user:me', '2026-08-01', '2026-08-31')).toBeUndefined()
  })
})
