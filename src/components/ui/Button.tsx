import type { ButtonHTMLAttributes } from 'react'
import { Check } from '@phosphor-icons/react'
import { cn } from '@/lib/cn'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost'
  block?: boolean
  /** Shows a check and "Saved" in place of the label. */
  done?: boolean
}

export function Button({ variant = 'primary', block, done, className, type = 'button', children, ...rest }: Props) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-ctl px-4 text-[13.5px] font-semibold transition active:scale-[0.98] disabled:opacity-50',
        variant === 'primary' && 'bg-btn text-btn-fg',
        variant === 'secondary' && 'border border-ctl bg-surface font-medium text-ink',
        variant === 'ghost' && 'font-medium text-ink-2 hover:bg-hover',
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {done ? (
        <>
          <Check weight="bold" size={16} className="pop" aria-hidden />
          Saved
        </>
      ) : (
        children
      )}
    </button>
  )
}
