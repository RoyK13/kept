import { describe, expect, it } from 'vitest'
import { parseAmfi, parseAmfiDate } from '../../../supabase/functions/mf-navs/parse'

const sample = `Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Plan;Option;Net Asset Value;Date

Open Ended Schemes(Children's Fund - Childrens' Fund)

Axis Mutual Fund

135762;INF846K01WO1;-;Axis Children's Fund;Direct Plan;Growth Option;31.9500;15-Dec-2026
135759;INF846K01WJ1;-;Axis Children's Fund;Regular Plan;Growth Option;27.7615;15-Dec-2026

Open Ended Schemes(Equity Scheme - Flexi Cap Fund)

PPFAS Mutual Fund

122639;INF879O01027;-;Parag Parikh Flexi Cap Fund;Direct Plan;Growth;97.0123;14-Dec-2026
999001;-;-;Some Old Fund;Regular Plan;Growth;N.A.;14-Dec-2026
999002;-;-;Zero Fund;Regular Plan;Growth;0.0000;14-Dec-2026
bad;row
`

describe('AMFI NAV file reader', () => {
  it('reads schemes with their fund house and category', () => {
    const { schemes } = parseAmfi(sample)
    expect(schemes).toHaveLength(3)
    expect(schemes[0]).toEqual({
      code: '135762',
      name: "Axis Children's Fund",
      fundHouse: 'Axis Mutual Fund',
      category: "Open Ended Schemes(Children's Fund - Childrens' Fund)",
      plan: 'Direct Plan',
      option: 'Growth Option',
      nav: 31.95,
      navDate: '2026-12-15',
    })
    expect(schemes[2]).toMatchObject({
      code: '122639',
      fundHouse: 'PPFAS Mutual Fund',
      nav: 97.0123,
      navDate: '2026-12-14',
    })
    expect(schemes[2].category).toContain('Flexi Cap')
  })
  it('leaves out schemes with no usable NAV instead of showing zero', () => {
    const { schemes, skipped } = parseAmfi(sample)
    expect(schemes.find((s) => s.code === '999001')).toBeUndefined()
    expect(schemes.find((s) => s.code === '999002')).toBeUndefined()
    expect(skipped).toBe(3)
  })
  it('turns AMFI dates into ISO dates', () => {
    expect(parseAmfiDate('05-Jan-2027')).toBe('2027-01-05')
    expect(parseAmfiDate('31/12/2026')).toBeNull()
  })
})
