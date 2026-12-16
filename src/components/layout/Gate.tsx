import { Outlet } from 'react-router'
import { useAppData } from '@/data/AppData'
import {
  useBills,
  useBudgets,
  useCategories,
  useGoals,
  useMerchantRules,
  useMonthRow,
  useRecentTransactions,
  useSettings,
} from '@/data/hooks'
import { useOnline } from '@/data/offline'
import { addMonths, monthStart } from '@/lib/finance/dates'
import { useToday } from '@/lib/useToday'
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

/** Loads what the main screens need, so all of them are saved for offline viewing. */
function useWarmOfflineCopy() {
  const today = useToday()
  const month = monthStart(today)
  useCategories()
  useRecentTransactions(today)
  useMonthRow(month)
  useBudgets(month)
  useBudgets(addMonths(month, -1))
  useBills()
  useGoals()
  useMerchantRules()
}

function Onboarded() {
  const settings = useSettings()
  const online = useOnline()
  useWarmOfflineCopy()
  if (!settings.data) {
    if (!online) {
      return (
        <p className="p-6 text-ink-2">
          You are offline and nothing is saved on this device yet. Connect to the internet and open
          Kept once.
        </p>
      )
    }
    if (settings.isError) {
      return (
        <p className="p-6 text-ink-2">
          Could not load your settings. Check your connection and refresh.
        </p>
      )
    }
    return <Loading />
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
