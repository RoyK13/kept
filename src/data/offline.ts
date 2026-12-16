import { useSyncExternalStore } from 'react'
import { onlineManager } from '@tanstack/react-query'
import type { Store } from './store'

/** Offline, only adding entries works (see outbox.ts). This event says another change was refused. */
export const OFFLINE_WRITE_EVENT = 'kept-offline-write'

export class OfflineError extends Error {
  constructor() {
    super('You are offline. Nothing was saved.')
    this.name = 'OfflineError'
  }
}

export function assertOnline() {
  if (navigator.onLine) return
  window.dispatchEvent(new Event(OFFLINE_WRITE_EVENT))
  throw new OfflineError()
}

const READS = /^(get|list|export)/

/** Refuses every change while offline, so nothing looks saved when it is not. */
export function readOnlyWhenOffline(store: Store): Store {
  return new Proxy(store, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown
      if (typeof value !== 'function' || READS.test(String(prop))) return value
      return async (...args: unknown[]) => {
        assertOnline()
        return (value as (...a: unknown[]) => unknown).apply(target, args)
      }
    },
  })
}

export function useOnline() {
  return useSyncExternalStore(
    (notify) => onlineManager.subscribe(notify),
    () => onlineManager.isOnline(),
  )
}
