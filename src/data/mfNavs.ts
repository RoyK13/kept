import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabaseClient'
import { useAppData } from './AppData'
import { assertOnline } from './offline'

export type Scheme = {
  code: string
  name: string
  fundHouse: string | null
  category: string | null
  plan: string | null
  option: string | null
  nav: number
  navDate: string
  /** The NAV before this one. Empty until the daily job has seen two different dates. */
  prevNav: number | null
  prevNavDate: string | null
  /** Units the person says they hold. Only on watchlist entries. */
  units?: number | null
}

type Row = {
  code: string
  name: string
  fund_house: string | null
  category: string | null
  plan: string | null
  option: string | null
  nav: number | string
  nav_date: string
  prev_nav: number | string | null
  prev_nav_date: string | null
}

const toScheme = (r: Row): Scheme => ({
  code: r.code,
  name: r.name,
  fundHouse: r.fund_house,
  category: r.category,
  plan: r.plan,
  option: r.option,
  nav: Number(r.nav),
  navDate: r.nav_date,
  prevNav: r.prev_nav === null ? null : Number(r.prev_nav),
  prevNavDate: r.prev_nav_date,
})

const COLS = 'code,name,fund_house,category,plan,option,nav,nav_date,prev_nav,prev_nav_date'

/** Words typed into search become LIKE patterns, so characters with a meaning there are removed. */
export function searchWords(q: string): string[] {
  return q
    .replace(/[%_\\,()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .slice(0, 6)
}

export function useSchemeSearch(query: string, growthOnly: boolean) {
  const words = searchWords(query)
  const ready = words.join('').length >= 3
  return useQuery({
    queryKey: ['mf-search', words.join(' '), growthOnly],
    enabled: !!supabase && ready,
    staleTime: 10 * 60 * 1000,
    queryFn: async (): Promise<Scheme[]> => {
      let q = supabase!.from('mf_schemes').select(COLS)
      for (const w of words) q = q.ilike('name', `%${w}%`)
      if (growthOnly) q = q.ilike('option', '%growth%')
      const { data, error } = await q.order('name').limit(25)
      if (error) throw new Error(error.message)
      return (data as Row[]).map(toScheme)
    },
  })
}

export function useWatchlist() {
  const { storeKey } = useAppData()
  return useQuery({
    queryKey: [storeKey, 'mf-watchlist'],
    enabled: !!supabase,
    queryFn: async (): Promise<Scheme[]> => {
      type Joined = { units?: number | string | null; mf_schemes: Row | Row[] | null }
      const read = (cols: string) =>
        supabase!
          .from('mf_watchlist')
          .select(`${cols}, mf_schemes ( ${COLS} )`)
          .order('added_at', { ascending: false })
      let res = await read('added_at, units')
      // Before the units column exists in the database, fall back to the list without it.
      if (res.error && /units/i.test(res.error.message)) res = await read('added_at')
      if (res.error) throw new Error(res.error.message)
      const out: Scheme[] = []
      for (const r of res.data as unknown as Joined[]) {
        const row = Array.isArray(r.mf_schemes) ? r.mf_schemes[0] : r.mf_schemes
        if (row) out.push({ ...toScheme(row), units: r.units == null ? null : Number(r.units) })
      }
      return out
    },
  })
}

export function useWatchActions() {
  const qc = useQueryClient()
  const { storeKey } = useAppData()
  const refresh = () => qc.invalidateQueries({ queryKey: [storeKey, 'mf-watchlist'] })
  const add = useMutation({
    networkMode: 'always',
    mutationFn: async (code: string) => {
      assertOnline()
      const { error } = await supabase!.from('mf_watchlist').insert({ scheme_code: code })
      // Already on the list is not a problem.
      if (error && error.code !== '23505') throw new Error(error.message)
    },
    onSuccess: refresh,
  })
  const setUnits = useMutation({
    networkMode: 'always',
    mutationFn: async ({ code, units }: { code: string; units: number | null }) => {
      assertOnline()
      const { error } = await supabase!
        .from('mf_watchlist')
        .update({ units })
        .eq('scheme_code', code)
      if (error) throw new Error(error.message)
    },
    onSuccess: refresh,
  })
  const remove = useMutation({
    networkMode: 'always',
    mutationFn: async (code: string) => {
      assertOnline()
      const { error } = await supabase!.from('mf_watchlist').delete().eq('scheme_code', code)
      if (error) throw new Error(error.message)
    },
    onSuccess: refresh,
  })
  return { add, remove, setUnits }
}
