import { useMemo, useSyncExternalStore } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import type { ISODate } from '@/lib/finance/dates'
import type { Store } from './store'
import type { MerchantRule, NewTransaction, Transaction } from './types'

/**
 * Expenses and income added without a connection wait here, on this device, until they can be sent.
 * Each gets its id on the device, so sending one twice cannot add it twice.
 */
export type Queued = { id: string; txn: NewTransaction; error: string | null }
type Box = { entries: Queued[]; rules: MerchantRule[] }

const keyFor = (userId: string) => `kept-outbox-v1:${userId}`
const listeners = new Set<() => void>()

function raw(userId: string | null) {
  return userId ? (localStorage.getItem(keyFor(userId)) ?? '') : ''
}

function parse(text: string): Box {
  try {
    const v = JSON.parse(text || 'null') as Box | null
    if (v && Array.isArray(v.entries) && Array.isArray(v.rules)) return v
  } catch {
    // Unreadable is the same as empty.
  }
  return { entries: [], rules: [] }
}

export const readOutbox = (userId: string) => parse(raw(userId))

/** Throws if the device cannot store it, so the person is never told something was saved when it was not. */
function write(userId: string, box: Box) {
  if (box.entries.length || box.rules.length)
    localStorage.setItem(keyFor(userId), JSON.stringify(box))
  else localStorage.removeItem(keyFor(userId))
  listeners.forEach((l) => l())
}

export function clearOutbox(userId: string) {
  localStorage.removeItem(keyFor(userId))
  listeners.forEach((l) => l())
}

export function subscribeOutbox(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useQueued(userId: string | null): Queued[] {
  const text = useSyncExternalStore(subscribeOutbox, () => raw(userId))
  return useMemo(() => parse(text).entries, [text])
}

export function asTransaction(q: Queued): Transaction {
  const t = q.txn
  return {
    id: q.id,
    kind: t.kind,
    amountPaise: t.amountPaise,
    occurredOn: t.occurredOn,
    categoryId: t.categoryId ?? null,
    payee: t.payee ?? null,
    note: t.note ?? null,
    source: t.source ?? 'manual',
    upiRef: t.upiRef ?? null,
    status: t.status ?? 'completed',
    categorySource: t.categorySource ?? null,
    confidence: t.confidence ?? null,
    unsynced: true,
    syncError: q.error,
  }
}

/** The server's entries plus the waiting ones that fall in the range, newest day first. */
export function withQueued(list: Transaction[], queued: Queued[], from: ISODate, to: ISODate) {
  const have = new Set(list.map((t) => t.id))
  const extra = queued
    .filter((q) => !have.has(q.id) && q.txn.occurredOn >= from && q.txn.occurredOn <= to)
    .map(asTransaction)
    .reverse()
  if (extra.length === 0) return list
  return [...extra, ...list].sort((a, b) => b.occurredOn.localeCompare(a.occurredOn))
}

const codeOf = (e: unknown) => String((e as { code?: unknown } | null)?.code ?? '')

/** The database looked at the entry and said no. Anything else is worth trying again later. */
const isRefusal = (code: string) =>
  (/^(22|23)/.test(code) && code !== '23505') || code === '42703' || code.startsWith('PGRST2')

/** Wraps the real store so that adding works with no connection. */
export function withOutbox(store: Store, userId: string): Store {
  const queue = (id: string, txn: NewTransaction) => {
    const box = readOutbox(userId)
    const entry = { id, txn, error: null }
    write(userId, { ...box, entries: [...box.entries.filter((e) => e.id !== id), entry] })
    return asTransaction(entry)
  }
  const waiting = (id: string) => readOutbox(userId).entries.find((e) => e.id === id)

  return {
    ...store,

    async addTransaction(input) {
      const txn = { ...input, id: input.id ?? crypto.randomUUID() }
      if (!navigator.onLine) return queue(txn.id, txn)
      try {
        return await store.addTransaction(txn)
      } catch (e) {
        // A weak connection: keep it and send it again. The same id stops a double entry.
        if (isRefusal(codeOf(e))) throw e
        return queue(txn.id, txn)
      }
    },

    async updateTransaction(id, patch) {
      const q = waiting(id)
      if (!q) return store.updateTransaction(id, patch)
      return queue(id, { ...q.txn, ...patch, id })
    },

    async deleteTransaction(id) {
      if (!waiting(id)) return store.deleteTransaction(id)
      const box = readOutbox(userId)
      write(userId, { ...box, entries: box.entries.filter((e) => e.id !== id) })
    },

    async restoreTransaction(txn) {
      if (!txn.unsynced) return store.restoreTransaction(txn)
      const { unsynced: _, syncError: __, ...rest } = txn
      return queue(txn.id, rest)
    },

    async upsertMerchantRule(rule) {
      if (navigator.onLine) return store.upsertMerchantRule(rule)
      const box = readOutbox(userId)
      const others = box.rules.filter((r) => r.merchantKey !== rule.merchantKey)
      write(userId, { ...box, rules: [...others, rule] })
    },
  }
}

/** Puts a just-sent entry into the loaded lists, so it does not blink out before the next refresh. */
function addToLoaded(qc: QueryClient, userId: string, t: Transaction) {
  for (const q of qc.getQueryCache().findAll({ queryKey: [`user:${userId}`, 'transactions'] })) {
    const list = q.state.data as Transaction[] | undefined
    const [, , from, to] = q.queryKey as string[]
    if (!list || t.occurredOn < from || t.occurredOn > to || list.some((x) => x.id === t.id))
      continue
    qc.setQueryData(q.queryKey, [t, ...list])
  }
}

let sending = false

/** Sends what is waiting. `store` must be the plain server store, not the wrapped one. */
export async function flushOutbox(userId: string, store: Store, qc: QueryClient) {
  if (sending) return
  sending = true
  let sent = 0
  try {
    for (const item of readOutbox(userId).entries) {
      if (item.error) continue
      let saved: Transaction
      try {
        saved = await store.addTransaction({ ...item.txn, id: item.id })
      } catch (e) {
        const code = codeOf(e)
        // Already there from an earlier try.
        if (code === '23505') saved = { ...asTransaction(item), unsynced: undefined }
        else if (isRefusal(code)) {
          const box = readOutbox(userId)
          const error = e instanceof Error ? e.message : 'Not accepted'
          write(userId, {
            ...box,
            entries: box.entries.map((x) => (x.id === item.id ? { ...x, error } : x)),
          })
          continue
        } else return
      }
      // It may have been edited or deleted while it was being sent.
      const now = readOutbox(userId).entries.find((x) => x.id === item.id)
      if (!now) {
        await store.deleteTransaction(item.id)
        continue
      }
      if (JSON.stringify(now.txn) !== JSON.stringify(item.txn))
        saved = await store.updateTransaction(item.id, now.txn)
      addToLoaded(qc, userId, saved)
      const box = readOutbox(userId)
      write(userId, { ...box, entries: box.entries.filter((x) => x.id !== item.id) })
      sent++
    }
    for (const rule of readOutbox(userId).rules) {
      try {
        await store.upsertMerchantRule(rule)
      } catch (e) {
        if (!isRefusal(codeOf(e))) return
      }
      const box = readOutbox(userId)
      write(userId, {
        ...box,
        rules: box.rules.filter((r) => r.merchantKey !== rule.merchantKey),
      })
      sent++
    }
  } catch {
    // Lost the connection part way. What is left stays for next time.
  } finally {
    sending = false
    if (sent) void qc.invalidateQueries({ queryKey: [`user:${userId}`] })
  }
}
