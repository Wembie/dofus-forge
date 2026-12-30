import type { AppItem } from '../data/loaders.ts'

// The catalog array is replaced (never mutated) when it reloads, so its
// identity is a safe cache key and a stale index can never be served.
const indexes = new WeakMap<readonly AppItem[], Map<number, AppItem>>()

/** ankama_id → item for a catalog array, built once per array. */
export function itemIndex(equipment: readonly AppItem[]): Map<number, AppItem> {
  let index = indexes.get(equipment)
  if (!index) {
    index = new Map(equipment.map(it => [it.ankama_id, it]))
    indexes.set(equipment, index)
  }
  return index
}
