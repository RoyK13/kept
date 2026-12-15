import { describe, expect, it } from 'vitest'
import { counts, spendByCategory, sum, totalsByMonth } from './aggregate'
import type { Txn } from './types'

const t = (over: Partial<Txn>): Txn => ({
  id: 'x',
  kind: 'expense',
  amountPaise: 100_00,
  categoryId: 'c',
  occurredOn: '2026-12-10',
  status: 'completed',
  ...over,
})

describe('entries marked not counted', () => {
  const list = [t({ id: 'a' }), t({ id: 'card-bill', amountPaise: 20_000_00, status: 'excluded' })]
  it('are left out of every total', () => {
    expect(counts(list[1])).toBe(false)
    expect(sum(list, 'expense')).toBe(100_00)
    expect(spendByCategory(list, '2026-12-01').get('c')).toBe(100_00)
    expect(totalsByMonth(list).get('2026-12-01')).toEqual({ spent: 100_00, income: 0 })
  })
  it('do not turn into income either', () => {
    const l = [t({ kind: 'income', amountPaise: 5_000_00, status: 'excluded' })]
    expect(sum(l, 'income')).toBe(0)
  })
})
