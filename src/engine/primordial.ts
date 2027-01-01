import type { BuildInput } from './types.ts'

export const PRIMORDIAL_DOFUS: Readonly<Record<number, number>> = { 1119: 694, 1120: 737, 1121: 7754, 1122: 739, 1123: 7115, 1124: 7114 }
type SetMembers = Pick<BuildInput['sets'][number], 'ankama_id' | 'items'>

export function grantedDofusIds(ids: Iterable<number | null | undefined>, sets: readonly SetMembers[]): number[] {
  const worn = new Set(ids)
  return sets.flatMap(set => PRIMORDIAL_DOFUS[set.ankama_id] && set.items.filter(id => worn.has(id)).length >= 2 ? [PRIMORDIAL_DOFUS[set.ankama_id]] : [])
}
