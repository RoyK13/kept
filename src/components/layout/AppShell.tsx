import { NavLink, Outlet, useLocation } from 'react-router'
import {
  HouseSimple,
  Receipt,
  Wallet,
  GearSix,
  PlusCircle,
  TrendUp,
  ChartLineUp,
} from '@phosphor-icons/react'
import { Segmented } from '@/components/ui/Segmented'
import { useTheme } from '@/lib/useTheme'
import { cn } from '@/lib/cn'
import { Wordmark } from '@/components/brand/Wordmark'
import { OfflineNotice } from './OfflineNotice'
import { HelpChat } from '@/features/help/HelpChat'

const NAV = [
  { to: '/', label: 'Overview', Icon: HouseSimple, end: true },
  { to: '/transactions', label: 'Transactions', Icon: Receipt },
  { to: '/budgets', label: 'Budgets', Icon: Wallet },
  { to: '/rates', label: 'FD rates', Icon: TrendUp },
  { to: '/funds', label: 'Mutual funds', Icon: ChartLineUp },
  { to: '/settings', label: 'Settings', Icon: GearSix },
]

export function AppShell() {
  const [theme, setTheme] = useTheme()
  // The entry screens have their own buttons along the bottom, so Ask AI stays out of their way.
  const { pathname } = useLocation()
  const entering = pathname === '/add' || pathname === '/share'
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[208px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-ring bg-surface px-3.5 py-5 md:flex">
        <Wordmark className="px-2.5 pb-5 text-[22px]" />
        <nav aria-label="Main" className="flex flex-col gap-0.5">
          {NAV.map(({ to, label, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-2.5 rounded-ctl px-2.5 py-2 text-[13.5px] font-medium',
                  isActive ? 'bg-hover text-[var(--accent)]' : 'text-ink-2 hover:bg-hover',
                )
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto">
          <div className="mb-3.5 px-1">
            <Segmented
              label="Theme"
              value={theme}
              onChange={setTheme}
              options={[
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
                { value: 'auto', label: 'Auto' },
              ]}
            />
          </div>
          <div className="border-t border-grid px-2.5 pt-3.5 text-xs leading-relaxed text-ink-2">
            <b className="mb-0.5 block font-semibold text-ink">Your data stays yours</b>
            Export everything or delete your account any time, from Settings.
          </div>
        </div>
      </aside>

      <main className="min-w-0 px-4 pb-36 pt-4 md:px-6 md:pb-24 md:pt-[18px]">
        <OfflineNotice />
        <Outlet />
      </main>

      {!entering && (
        <HelpChat className="fixed bottom-[calc(max(env(safe-area-inset-bottom),10px)+74px)] right-4 z-40 md:bottom-5 md:right-6" />
      )}

      <nav
        aria-label="Main"
        className="fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),10px)] z-40 grid grid-cols-5 rounded-[22px] border border-ring bg-surface px-1.5 py-1.5 text-[10px] text-ink-2 md:hidden"
      >
        <TabLink to="/" label="Overview" Icon={HouseSimple} end />
        <TabLink to="/transactions" label="Activity" Icon={Receipt} />
        <TabLink to="/add" label="Add" Icon={PlusCircle} aria="Add expense" />
        <TabLink to="/budgets" label="Budgets" Icon={Wallet} />
        <TabLink to="/settings" label="Settings" Icon={GearSix} />
      </nav>
    </div>
  )
}

function TabLink({
  to,
  label,
  Icon,
  end,
  aria,
}: {
  to: string
  label: string
  Icon: typeof HouseSimple
  end?: boolean
  aria?: string
}) {
  return (
    <NavLink
      to={to}
      end={end}
      aria-label={aria}
      className={({ isActive }) =>
        cn(
          'grid min-h-12 content-center justify-items-center gap-0.5 rounded-[16px] font-medium',
          isActive &&
            'bg-[var(--g-ctl)] text-[var(--accent)] shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon size={24} weight={isActive ? 'fill' : 'regular'} />
          {label}
        </>
      )}
    </NavLink>
  )
}
