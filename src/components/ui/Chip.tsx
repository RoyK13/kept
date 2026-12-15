import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/cn'

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean; suggested?: boolean }

export function Chip({ selected, suggested, className, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'min-h-8 rounded-[10px] border px-3 py-1.5 text-[13px] font-medium transition',
        selected ? 'border-btn bg-btn text-btn-fg' : 'border-ctl bg-surface text-ink',
        suggested && !selected && 'border-dashed',
        className,
      )}
      {...rest}
    />
  )
}
