import { Moon, Sun } from '@phosphor-icons/react'
import { useTheme } from '@/lib/useTheme'
import { resolveTheme } from '@/lib/theme'
import { cn } from '@/lib/cn'

/** A small switch that flips between light and dark. It saves the choice like the Settings control. */
export function ThemeSwitch({ className }: { className?: string }) {
  const [pref, setPref] = useTheme()
  const dark = resolveTheme(pref) === 'dark'
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      onClick={() => setPref(dark ? 'light' : 'dark')}
      style={{
        backgroundColor: dark
          ? 'color-mix(in srgb, var(--accent) 62%, transparent)'
          : 'var(--g-ctl)',
        borderColor: dark ? 'color-mix(in srgb, var(--accent) 70%, white)' : 'var(--g-edge)',
      }}
      className={cn(
        'relative inline-block h-[30px] w-[52px] shrink-0 rounded-[15px] border backdrop-blur-md backdrop-saturate-150',
        'shadow-[inset_0_1px_0_rgb(255_255_255/0.55),inset_0_-1px_2px_rgb(0_0_0/0.08),0_4px_14px_rgb(30_70_150/0.18)]',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute left-[2px] top-[2px] grid size-[24px] place-items-center rounded-full bg-white/95 text-[#3a3a3c] shadow-[inset_0_1px_0_rgb(255_255_255),0_2px_6px_rgb(0_0_0/0.28)] transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]',
          dark && 'translate-x-[22px]',
        )}
      >
        {dark ? <Moon size={14} weight="fill" /> : <Sun size={14} weight="fill" />}
      </span>
    </button>
  )
}
