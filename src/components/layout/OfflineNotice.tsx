import { useEffect, useState, useSyncExternalStore } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useAppData } from '@/data/AppData'
import { OFFLINE_WRITE_EVENT, useOnline } from '@/data/offline'
import { useQueued } from '@/data/outbox'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'

const note =
  'mx-auto mb-3 max-w-3xl rounded-ctl border border-ring bg-surface px-3.5 py-2.5 text-[13px] text-ink-2'

const when = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

/** When the newest of the person's loaded figures arrived, and whether a refresh of any has failed. */
function useFigureAge() {
  const cache = useQueryClient().getQueryCache()
  const snapshot = () => {
    let savedAt = 0
    let stale = false
    for (const q of cache.getAll()) {
      if (q.state.data === undefined || !String(q.queryKey[0]).startsWith('user:')) continue
      savedAt = Math.max(savedAt, q.state.dataUpdatedAt)
      if (q.state.status === 'error') stale = true
    }
    return `${savedAt}|${stale ? 1 : 0}`
  }
  const [savedAt, stale] = useSyncExternalStore((n) => cache.subscribe(n), snapshot).split('|')
  return { savedAt: Number(savedAt), stale: stale === '1' }
}

/** Says when the figures on screen are old, and when a change was refused for being offline. */
export function OfflineNotice() {
  const online = useOnline()
  const { savedAt, stale } = useFigureAge()
  const { storeKey } = useAppData()
  const queued = useQueued(storeKey.startsWith('user:') ? storeKey.slice(5) : null)
  const refusedEntries = queued.filter((q) => q.error).length
  const waiting = queued.length - refusedEntries
  const [refused, setRefused] = useState(false)

  useEffect(() => {
    const onRefused = () => setRefused(true)
    window.addEventListener(OFFLINE_WRITE_EVENT, onRefused)
    return () => window.removeEventListener(OFFLINE_WRITE_EVENT, onRefused)
  }, [])

  return (
    <>
      {(!online || stale) && (
        <p role="status" className={note}>
          <b className="font-semibold text-ink">
            {online ? 'Could not reach the server.' : 'You are offline.'}
          </b>{' '}
          {savedAt > 0 && `Showing figures from ${when.format(savedAt)}. `}
          {!online && 'You can add expenses and income. Other changes need a connection.'}
        </p>
      )}
      {waiting > 0 && (
        <p role="status" className={note}>
          {waiting === 1 ? '1 entry is' : `${waiting} entries are`} waiting to sync.
        </p>
      )}
      {refusedEntries > 0 && (
        <p role="alert" className={note}>
          <b className="font-semibold text-ink">
            {refusedEntries === 1 ? '1 entry was' : `${refusedEntries} entries were`} not accepted.
          </b>{' '}
          Open {refusedEntries === 1 ? 'it' : 'them'} in Activity to fix or delete.
        </p>
      )}
      {refused && (
        <Dialog open={refused} onClose={() => setRefused(false)} title="You are offline">
          <p className="mb-4 text-[13.5px] text-ink-2">
            Nothing was saved. Offline, only new expenses and income can be added. Connect to the
            internet to make this change.
          </p>
          <Button onClick={() => setRefused(false)}>OK</Button>
        </Dialog>
      )}
    </>
  )
}
