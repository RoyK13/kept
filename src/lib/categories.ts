import type { Category } from '@/data/types'

export const MAX_CATEGORY_NAME = 30
/** The colour slots the design has (--s1 to --s8). */
const SLOTS = 8

export function cleanCategoryName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim()
}

/**
 * Null when the name is fine, otherwise a sentence to show the person. A deleted category still holds its name
 * (it can be brought back), so its name counts as taken. Pass exceptId when renaming, to skip the category itself.
 */
export function categoryNameProblem(
  raw: string,
  existing: Category[],
  exceptId?: string,
): string | null {
  const name = cleanCategoryName(raw)
  if (name.length === 0) return 'Type a name for the category.'
  if (name.length > MAX_CATEGORY_NAME) return `Keep it to ${MAX_CATEGORY_NAME} characters or fewer.`
  const clash = existing.find(
    (c) => c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase(),
  )
  if (clash) {
    return clash.archived
      ? 'A deleted category already has that name. Add it from "Add a category" to bring it back.'
      : 'You already have a category with that name.'
  }
  return null
}

/** The least used colour, lowest number first, so new categories spread across the palette. */
export function nextSlot(existing: Category[]): number {
  const counts = Array.from({ length: SLOTS }, () => 0)
  for (const c of existing) if (c.slot >= 1 && c.slot <= SLOTS) counts[c.slot - 1]++
  return counts.indexOf(Math.min(...counts)) + 1
}

export const nextSortOrder = (existing: Category[]) =>
  existing.reduce((m, c) => Math.max(m, c.sortOrder), 0) + 1
