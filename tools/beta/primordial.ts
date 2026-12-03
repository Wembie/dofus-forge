import type { BuildInput } from '../../src/engine/types.ts'

export const PRIMORDIAL_DOFUS: Readonly<Record<number, number>> = { 1119: 694, 1120: 737, 1121: 7754, 1122: 739, 1123: 7115, 1124: 7114 }
type SetMembers = Pick<BuildInput['sets'][number], 'ankama_id' | 'items'>
let catalogSets: readonly SetMembers[] = []

export function setPrimordialCatalog(sets: readonly SetMembers[]) { catalogSets = sets }

export function grantedDofusIds(ids: Iterable<number | null | undefined>, sets: readonly SetMembers[] = catalogSets): number[] {
  const worn = new Set(ids)
  return sets.flatMap(set => PRIMORDIAL_DOFUS[set.ankama_id] && set.items.filter(id => worn.has(id)).length >= 2 ? [PRIMORDIAL_DOFUS[set.ankama_id]] : [])
}

export function primordialStatsInput(input: BuildInput): BuildInput {
  const ids = new Set(input.items.map(item => item.ankama_id))
  const grants = new Set(grantedDofusIds(ids, input.sets))
  return { ...input, sets: input.sets.map(set => {
    const dofus = PRIMORDIAL_DOFUS[set.ankama_id]
    if (!grants.has(dofus) || !ids.has(dofus)) return set
    const native = new Map((set.bonuses[2] ?? []).map(e => [e.stat, e.max || e.min]))
    return { ...set, bonuses: Object.fromEntries(Object.entries(set.bonuses).map(([tier, effects]) => [tier, Number(tier) < 2 ? effects : effects.map(e => {
      const amount = native.get(e.stat) ?? 0
      return amount ? { ...e, min: e.min - amount, max: e.max ? e.max - amount : 0 } : e
    })])) }
  }) }
}

export function primordialPassiveItems<T extends { ankama_id: number }>(items: T[], equipment: T[], sets = catalogSets): T[] {
  const ids = new Set(items.map(item => item.ankama_id))
  return [...items, ...grantedDofusIds(ids, sets).flatMap(id => ids.has(id) ? [] : equipment.filter(item => item.ankama_id === id))]
}
