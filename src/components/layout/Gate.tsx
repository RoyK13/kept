import { Outlet } from 'react-router'
import { useAppData } from '@/data/AppData'
import { useSettings } from '@/data/hooks'
import { Welcome } from '@/features/auth/Welcome'
import { Onboarding } from '@/features/auth/Onboarding'
import { Skeleton } from '@/components/ui/Skeleton'

function Loading() {
  return (
    <div className="mx-auto grid max-w-3xl gap-4 p-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-10 w-48" />
      <Skeleton className="h-40" />
      <Skeleton className="h-64" />
    </div>
  )
}

function Onboarded() {
  const settings = useSettings()
  if (settings.isPending) return <Loading />
  if (settings.isError) {
    return <p className="p-6 text-ink-2">Could not load your settings. Check your connection and refresh.</p>
  }
  if (!settings.data.onboarded) return <Onboarding />
  return <Outlet />
}

/** Sends people to sign-in, then onboarding, before the app itself. */
export function Gate() {
  const { mode } = useAppData()
  if (mode === 'loading') return <Loading />
  if (mode === 'signedOut') return <Welcome />
  return <Onboarded />
}
