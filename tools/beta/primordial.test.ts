import { afterEach, describe, expect, it } from 'vitest'
import type { AppItem, AppSet } from '../../src/data/loaders.ts'
import type { BuildInput } from '../../src/engine/types.ts'
import { computeStats } from './stats.ts'
import { passiveBonus } from './passives.ts'
import { grantedDofusIds, primordialPassiveItems, PRIMORDIAL_DOFUS, setPrimordialCatalog } from './primordial.ts'

const effect = (stat: string, min: number) => ({ stat, min, max: 0 })
const fixture = (id: number, stat: string, value: number) => {
  const dofus = PRIMORDIAL_DOFUS[id]
  const set: AppSet = { ankama_id: id, name: 'Primordial', items: [1, 2, 3], bonuses: { 2: [effect(stat, value)], 3: [effect(stat, value), effect('AP', 1)] } }
  const piece = (id: number): AppItem => ({ ankama_id: id, name: 'Piece', level: 200, type: 'Hat', slot: 'hat', set_id: set.ankama_id, effects: [], image_url: null })
  const item: AppItem = { ...piece(dofus), set_id: null, slot: 'dofus', effects: [effect(stat, value)] }
  const build: BuildInput = { class: 'iop', level: 200, allocated: { vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0 }, scrolled: { vitality: false, wisdom: false, strength: false, intelligence: false, chance: false, agility: false }, items: [piece(1), piece(2)], sets: [set] }
  return { set, build, item, piece }
}
afterEach(() => setPrimordialCatalog([]))
describe('Primordial set and its associated Dofus', () => {
  it.each([[1119, 'Power', 80, 'power'], [1120, 'Vitality', 200, 'vitality'], [1121, 'AP', 1, 'apRaw'], [1122, '% Critical', 10, 'critChance'], [1123, '% Air Resistance', 4, 'airResPercentRaw'], [1124, 'Dodge', 40, 'dodge']] as const)('does not stack native stats for set %s', (id, stat, value, key) => {
    const { build, item, piece } = fixture(id, stat, value)
    // Ochre's three-piece tier contains both its native AP and the extra AP.
    if (stat === 'AP') build.sets[0].bonuses[3] = [effect('AP', 2)]
    const without = computeStats(build)
    const withDofus = computeStats({ ...build, items: [...build.items, item] })
    expect(withDofus[key]).toBe(without[key])
    const three = computeStats({ ...build, items: [...build.items, item, piece(3)] })
    expect(three.apRaw).toBe(withDofus.apRaw + 1)
    expect(build.sets[0].bonuses[2]).toEqual([effect(stat, value)])
  })
  it('requires two distinct pieces and leaves a lone Dofus untouched', () => {
    const { build, item } = fixture(1122, '% Critical', 10)
    expect(grantedDofusIds([1, 1], build.sets)).toEqual([])
    expect(computeStats({ ...build, items: [build.items[0], item] }).critChance).toBe(10)
    expect(grantedDofusIds([1, 2], build.sets)).toEqual([739])
  })
  it('grants the same passive once and removes it when the set is broken', () => {
    const { set, build, item } = fixture(1122, '% Critical', 10)
    setPrimordialCatalog([set])
    const state = { '739.0': 3 }
    expect(passiveBonus([1, 2], state)).toEqual(passiveBonus([739], state))
    expect(passiveBonus([1, 2, 739], state)).toEqual(passiveBonus([739], state))
    expect(passiveBonus([1], state)).toEqual({})
    expect(primordialPassiveItems(build.items as AppItem[], [item], [set]).map(i => i.ankama_id)).toEqual([1, 2, 739])
    expect(primordialPassiveItems([...build.items, item] as AppItem[], [item], [set]).map(i => i.ankama_id)).toEqual([1, 2, 739])
  })
})
