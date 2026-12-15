/** Change between two NAVs. Null when there is no earlier NAV to compare with. */
export function navChange(
  nav: number,
  prevNav: number | null,
): { amount: number; pct: number } | null {
  if (prevNav === null || !(prevNav > 0)) return null
  const amount = nav - prevNav
  return { amount, pct: (amount / prevNav) * 100 }
}
