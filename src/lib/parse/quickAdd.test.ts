import { merchantKey, parseQuickAdd, type ParsedEntry } from './quickAdd'

const TODAY = '2026-12-15' // a Tuesday

function ok(input: string, learned: Record<string, string> = {}): ParsedEntry {
  const r = parseQuickAdd(input, TODAY, learned)
  if (!r.ok) throw new Error(`expected a parse, got: ${r.reason}`)
  return r
}

describe('parseQuickAdd', () => {
  it('reads the headline example', () => {
    const r = ok('lunch 280 yesterday')
    expect(r.amountPaise).toBe(28000)
    expect(r.occurredOn).toBe('2026-12-14')
    expect(r.kind).toBe('expense')
    expect(r.description).toBe('lunch')
    expect(r.categoryHint).toBe('Food')
    expect(r.categorySource).toBe('rule')
  })

  it('defaults the date to today', () => {
    expect(ok('uber 312').occurredOn).toBe(TODAY)
    expect(ok('uber 312').categoryHint).toBe('Transport')
  })

  it('understands rupee markers, commas, decimals and k', () => {
    expect(ok('₹1,200 rent').amountPaise).toBe(120000)
    expect(ok('Rs. 45.50 tea').amountPaise).toBe(4550)
    expect(ok('rent 12k').amountPaise).toBe(1200000)
    expect(ok('1,20,000 salary').amountPaise).toBe(12000000)
    expect(ok('bonus 1.5k').amountPaise).toBe(150000)
  })

  it('prefers the larger number when there are several ("2 coffees 80")', () => {
    expect(ok('2 coffees 80').amountPaise).toBe(8000)
    expect(ok('coffee ₹4 2 people').amountPaise).toBe(400)
  })

  it('reads dates written several ways', () => {
    expect(ok('chai 20 day before yesterday').occurredOn).toBe('2026-12-13')
    expect(ok('movie 600 on 3 dec').occurredOn).toBe('2026-12-03')
    expect(ok('movie 600 dec 3rd').occurredOn).toBe('2026-12-03')
    expect(ok('pharmacy 250 12/12').occurredOn).toBe('2026-12-12')
    expect(ok('pharmacy 250 5/11/2026').occurredOn).toBe('2026-11-05')
    expect(ok('fuel 500 last friday').occurredOn).toBe('2026-12-11')
    expect(ok('fuel 500 on monday').occurredOn).toBe('2026-12-14')
  })

  it('does not treat a date number as the amount', () => {
    const r = ok('swiggy 340 on 3 dec')
    expect(r.amountPaise).toBe(34000)
    expect(r.occurredOn).toBe('2026-12-03')
  })

  it('never lands in the future: a later day-and-month means last year', () => {
    expect(ok('gift 900 on 20 dec').occurredOn).toBe('2025-12-20')
  })

  it('rejects impossible dates by falling back to today', () => {
    expect(ok('lunch 100 on 31 feb').occurredOn).toBe(TODAY)
  })

  it('spots income', () => {
    const r = ok('+18000 client invoice')
    expect(r.kind).toBe('income')
    expect(r.amountPaise).toBe(1800000)
    expect(r.categoryHint).toBeNull()
    expect(ok('salary 50000 on 1 dec').kind).toBe('income')
  })

  it('lets what the user taught us beat the keywords', () => {
    const learned = { [merchantKey('swiggy')]: 'cat-123' }
    const r = ok('swiggy 340', learned)
    expect(r.categoryHint).toBe('cat-123')
    expect(r.categorySource).toBe('learned')
    expect(r.confidence).toBe(1)
  })

  it('leaves the category empty when nothing matches', () => {
    const r = ok('xyz 100')
    expect(r.categoryHint).toBeNull()
    expect(r.confidence).toBe(0)
  })

  it('fails politely', () => {
    expect(parseQuickAdd('', TODAY).ok).toBe(false)
    expect(parseQuickAdd('lunch', TODAY).ok).toBe(false)
    expect(parseQuickAdd('lunch 0', TODAY).ok).toBe(false)
  })

  it('normalises merchant keys', () => {
    expect(merchantKey('  SWIGGY*Order #44 ')).toBe('swiggy order 44')
  })
})
