import { cn } from '@/lib/cn'

type Option<T extends string> = { value: T; label: string }

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Option<T>[]
  value: T
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid rounded-[10px] bg-track p-[2px] text-[13px]"
      style={{ gridTemplateColumns: `repeat(${options.length}, 1fr)` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'min-h-8 rounded-[8px] py-1.5 font-medium',
            o.value === value
              ? 'bg-[var(--seg-on)] text-ink shadow-[0_1px_3px_rgb(0_0_0/0.18)]'
              : 'text-ink-2',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
