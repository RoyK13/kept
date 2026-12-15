import { describe, expect, it } from 'vitest'
import type { Category } from '@/data/types'
import { categoryNameProblem, cleanCategoryName, nextSlot, nextSortOrder } from './categories'

const cat = (name: string, slot: number, sortOrder: number, archived = false): Category => ({
  id: name,
  name,
  slot,
  sortOrder,
  archived,
})
const eight = Array.from({ length: 8 }, (_, i) => cat(`C${i + 1}`, i + 1, i + 1))

describe('categories', () => {
  it('tidies spaces in a name', () => {
    expect(cleanCategoryName('  Pet   care ')).toBe('Pet care')
  })
  it('rejects empty, too long and repeated names, ignoring case and archived ones', () => {
    expect(categoryNameProblem('   ', eight)).toMatch(/name/)
    expect(categoryNameProblem('x'.repeat(31), eight)).toMatch(/30/)
    expect(categoryNameProblem('c3', eight)).toMatch(/already/)
    expect(categoryNameProblem('Old', [cat('Old', 1, 1, true)])).toMatch(/already/)
    expect(categoryNameProblem('Pet care', eight)).toBeNull()
  })
  it('lets a category keep its own name when renamed, but not take another one', () => {
    expect(categoryNameProblem('c3', eight, 'C3')).toBeNull()
    expect(categoryNameProblem('C4', eight, 'C3')).toMatch(/already/)
  })
  it('picks the least used colour, lowest number first', () => {
    expect(nextSlot([])).toBe(1)
    expect(nextSlot(eight)).toBe(1)
    expect(nextSlot([...eight, cat('Nine', 1, 9)])).toBe(2)
    expect(nextSlot(eight.filter((c) => c.slot !== 5))).toBe(5)
  })
  it('puts a new category last', () => {
    expect(nextSortOrder(eight)).toBe(9)
    expect(nextSortOrder([])).toBe(1)
  })
})
