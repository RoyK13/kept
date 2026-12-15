import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabaseClient'
import type { FdRate } from '@/lib/fd/insight'

type Row = {
  bank: string
  label: string
  general_pct: number | null
  senior_pct: number | null
  kind: FdRate['kind']
  detail: FdRate['detail'] | null
  effective_text: string | null
  note: string | null
  source_url: string
  fetched_at: string | null
}

/** Rates are shared by everyone, so they come straight from the table and not from the per-user store. */
export function useFdRates() {
  return useQuery({
    queryKey: ['fd-rates'],
    enabled: !!supabase,
    staleTime: 60 * 60 * 1000,
    queryFn: async (): Promise<FdRate[]> => {
      const { data, error } = await supabase!.from('fd_rates').select('*').order('label')
      if (error) throw new Error(error.message)
      const rows = (data as Row[]).map((r) => ({
        bank: r.bank,
        label: r.label,
        generalPct: r.general_pct === null ? null : Number(r.general_pct),
        seniorPct: r.senior_pct === null ? null : Number(r.senior_pct),
        kind: r.kind,
        detail: r.detail ?? [],
        effectiveText: r.effective_text,
        note: r.note,
        sourceUrl: r.source_url,
        fetchedAt: r.fetched_at,
      }))
      // Banks with a rate first, link-only banks after, each group A to Z.
      return rows.sort(
        (a, b) =>
          Number(a.kind === 'link') - Number(b.kind === 'link') || a.label.localeCompare(b.label),
      )
    },
  })
}
