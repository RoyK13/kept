export function Bar({ pct, color }: { pct: number; color: string }) {
  const w = Math.max(0, Math.min(100, pct))
  return (
    <div className="relative h-2 rounded bg-track" role="presentation">
      <i className="bar-fill absolute inset-y-0 left-0 rounded" style={{ width: `${w}%`, background: color }} />
    </div>
  )
}
