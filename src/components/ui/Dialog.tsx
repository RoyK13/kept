import { useEffect, useRef, type ReactNode } from 'react'

/** A modal built on the native <dialog>: focus is trapped and Escape closes it. */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (open && !el.open) el.showModal()
    if (!open && el.open) el.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className="sheet m-auto w-[min(92vw,440px)] rounded-card border border-ring bg-surface p-0 text-ink backdrop:bg-black/40 max-md:mb-0 max-md:mt-auto max-md:w-full max-md:max-w-none max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0"
    >
      {open && (
        <div className="p-5 max-md:pb-[max(env(safe-area-inset-bottom),20px)] max-md:pt-2">
          <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-axis md:hidden" aria-hidden />
          <h2 className="mb-4 text-[17px] font-semibold tracking-tight">{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  )
}
