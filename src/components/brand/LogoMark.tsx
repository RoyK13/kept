import { useId } from 'react'

/** The Kept mark: a K whose leg ends in a full stop. Decorative, so it is hidden from screen readers. */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  const id = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className={className}>
      <defs>
        <clipPath id={id}>
          <rect x="0" y="10" width="64" height="54" />
        </clipPath>
      </defs>
      <rect width="64" height="64" rx="14" fill="var(--ink)" />
      <g clipPath={`url(#${id})`} fill="none" stroke="var(--plane)" strokeWidth="7">
        <path d="M19.5 10v34" />
        <path d="M23 29L40 9" />
        <path d="M27 28l10.5 16.5" />
      </g>
      <circle cx="42.2" cy="51.8" r="4" fill="var(--plane)" />
    </svg>
  )
}
