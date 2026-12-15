import { LogoMark } from './LogoMark'

/** The mark beside "Kept" and a small solid dot. The dot is decoration, so it is hidden from screen readers. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <LogoMark size={28} className="shrink-0" />
      <span>
        Kept
        <span aria-hidden className="ml-[3px] inline-block size-[0.24em] rounded-full bg-current" />
      </span>
    </div>
  )
}
