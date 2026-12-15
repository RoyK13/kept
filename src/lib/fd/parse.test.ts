import { describe, expect, it } from 'vitest'
import {
  checkParsed,
  parseHdfc,
  parseIcici,
  parseKotak,
  parseSbi,
} from '../../../supabase/functions/fd-rates/parse'

const sbiPage = `<h2>Revision in Interest Rates on Retail Domestic Term Deposits (Below Rs. 3 crore) w.e.f 15.12.2026</h2>
<table><tr><th>Tenors</th><th>Public</th><th>Senior Citizen</th></tr>
<tr><td>7 days to 45 days</td><td>3.05</td><td>3.55</td></tr>
<tr><td>46 days to 90&nbsp;days</td><td>5.00</td><td>5.50</td></tr>
<tr><td>1 Year to less than 2 years</td><td>6.50</td><td>7.00</td></tr>
<tr><td>2 years to less than 3 years</td><td>6.65</td><td>7.15</td></tr>
<tr><td>5 years and up to 10 years</td><td>6.05</td><td> 7.05*</td></tr></table>
<h3>NON-CALLABLE TERM DEPOSIT</h3><table><tr><td>1 Year</td><td>0.15% above Card Rate</td><td>6.65%</td></tr></table>`

describe('bank page readers', () => {
  it('reads the SBI tenor table and stops before the non-callable section', () => {
    const p = parseSbi(sbiPage)!
    expect(p.kind).toBe('full')
    expect(p.detail).toHaveLength(5)
    expect(p.detail[2]).toEqual({ tenor: '1 Year to less than 2 years', general: 6.5, senior: 7 })
    expect(p.detail[4].senior).toBe(7.05)
    expect(p.generalPct).toBe(6.65)
    expect(p.seniorPct).toBe(7.15)
    expect(p.effectiveText).toBe('In force from 15-12-2026')
  })

  it('reads the HDFC headline from escaped page markup', () => {
    const p = parseHdfc(
      '<span>FD Interest Rates (December 2026)</span><p>6.60% Regular Citizens &amp; 7.20% Senior Citizens</p>',
    )!
    expect(p).toMatchObject({
      generalPct: 6.6,
      seniorPct: 7.2,
      kind: 'headline',
      effectiveText: 'Page dated December 2026',
    })
  })

  it('reads the ICICI headline from the page description', () => {
    const p = parseIcici(
      '<meta name="description" content="offered by ICICI Bank 6.90% for general customers and 7.50% for Senior Citizens. Start"/>',
    )!
    expect(p).toMatchObject({ generalPct: 6.9, seniorPct: 7.5 })
  })

  it('reads the Kotak up-to rate and gives no senior rate', () => {
    const p = parseKotak('<h2>Earn up to 7.00%* p.a. with Kotak Fixed Deposits</h2>')!
    expect(p.generalPct).toBe(7)
    expect(p.seniorPct).toBeNull()
    expect(p.note).toMatch(/conditions/)
  })

  it('returns null when the page layout is not what we expect', () => {
    for (const f of [parseSbi, parseHdfc, parseIcici, parseKotak])
      expect(f('<html><body>Page moved</body></html>')).toBeNull()
  })

  it('rejects implausible rates so a bad read never replaces a good one', () => {
    const bad = parseHdfc('<p>66.0% Regular Citizens &amp; 7.20% Senior Citizens</p>')
    expect(bad).toBeNull()
    expect(
      checkParsed({
        generalPct: 0.5,
        seniorPct: null,
        kind: 'headline',
        detail: [],
        effectiveText: null,
        note: null,
      }),
    ).toBeNull()
    expect(
      checkParsed({
        generalPct: 6.5,
        seniorPct: 7,
        kind: 'headline',
        detail: [],
        effectiveText: null,
        note: null,
      }),
    ).not.toBeNull()
  })
})
