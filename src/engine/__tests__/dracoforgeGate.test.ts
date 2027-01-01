// Covers the 3.8 mechanics (caps, primordial sets) once the version gate is
// open. The sibling stats.test.ts/passives.test.ts run against today's real
// (pre-3.8) game version and so prove the gate-closed path is untouched;
// this file forces the gate open to prove the gated path itself.
import { describe, expect, it, vi } from 'vitest'
import type { BuildInput } from '../types.ts'
import { computeStats } from '../stats.ts'
import { effectCaps } from '../statCaps.ts'
import { passiveBonus, withPassives } from '../passives.ts'
import { grantedDofusIds, PRIMORDIAL_DOFUS } from '../primordial.ts'

vi.mock('../../data/gameVersion.ts', () => ({ DOFUS_GAME_VERSION: '3.8.0.0' }))
vi.mock('../../data/passives.generated.ts', async importOriginal => {
  const actual = await importOriginal<typeof import('../../data/passives.generated.ts')>()
  return { ...actual, PASSIVE_DATA_VERSION: { gameVersion: '3.8.0.0' } }
})

const effect = (stat: string, min: number) => ({ stat, min, max: 0 })
const zeroChars = { vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0 }
const noScrolls = { vitality: false, wisdom: false, strength: false, intelligence: false, chance: false, agility: false }

describe('AP/MP/Range/Summons caps (Dofus 3.8)', () => {
  it('uses the lowest applicable item maximum and retains the raw total', () => {
    const build: BuildInput = {
      class: 'iop', level: 200, allocated: zeroChars, scrolled: noScrolls, sets: [],
      items: [{ ankama_id: 1, set_id: null, slot: 'cape', effects: [effect('AP', 5), effect('AP Max.', 8), effect('AP Max.', 7), effect('MP', 4), effect('MP Max.', 4)] }],
    }
    const stats = computeStats(build)
    expect(stats.apRaw).toBe(12); expect(stats.ap).toBe(7)
    expect(stats.mpRaw).toBe(7); expect(stats.mp).toBe(4)
    expect(stats.caps).toEqual({ ap: 7, mp: 4, range: 6, summons: 6 })
  })

  it('also handles range and summons without adding cap values as bonuses', () => {
    const build: BuildInput = {
      class: 'iop', level: 200, allocated: zeroChars, scrolled: noScrolls, sets: [],
      items: [{ ankama_id: 1, set_id: null, slot: 'cape', effects: [effect('Range', 6), effect('Summons', 5), effect('Range Max.', 4), effect('Summons Max.', 4)] }],
    }
    const stats = computeStats(build)
    expect(stats.range).toBe(4); expect(stats.summons).toBe(4)
    expect(effectCaps([effect('AP Max.', -7)])).toEqual({ ap: 12, mp: 6, range: 6, summons: 6 })
  })

  it('applies only the active set tier and counts duplicate item ids once', () => {
    const piece = { ankama_id: 1, set_id: 9, slot: 'cape', effects: [effect('MP', 3), effect('Range', 5), effect('Summons', 5)] }
    const build: BuildInput = {
      class: 'iop', level: 200, allocated: zeroChars, scrolled: noScrolls,
      items: [piece, { ...piece, ankama_id: 2, effects: [] }],
      sets: [{ ankama_id: 9, items: [1, 2, 3], bonuses: { 2: [effect('MP Max.', 4)], 3: [effect('MP Max.', 2), effect('Range Max.', 2)] } }],
    }
    expect(computeStats(build).mp).toBe(4)
    build.items.push({ ...piece, ankama_id: 2, effects: [] })
    expect(computeStats(build).mp).toBe(4)
    build.items.push({ ...piece, ankama_id: 3, effects: [] })
    expect(computeStats(build).mp).toBe(2)
    expect(computeStats(build).range).toBe(2)
  })

  // Client 3.8.4.9: "Characters cannot have more than 12 AP with their
  // equipment bonuses, but they can exceed this limit in fights thanks to
  // temporary bonuses." The 6 MP and 6 Range texts say the same.
  it('combat passives go on top of the 12 AP, 6 MP and 6 Range gear caps', () => {
    const gear = (...effects: ReturnType<typeof effect>[]) => computeStats({
      class: 'iop', level: 200, allocated: zeroChars, scrolled: noScrolls, sets: [],
      items: [{ ankama_id: 1, set_id: null, slot: 'cape', effects }],
    })
    const capped = gear(effect('AP', 7), effect('MP', 3), effect('Range', 8))
    expect([capped.ap, capped.mp, capped.range]).toEqual([12, 6, 6])
    const combat = withPassives(capped, { ap: 1, mp: 2, range: 3 })
    expect([combat.ap, combat.mp, combat.range]).toEqual([13, 8, 9])
    // What the gear wastes past the cap is the same with and without them.
    expect([combat.apRaw - combat.ap, combat.mpRaw - combat.mp, combat.rangeRaw - combat.range]).toEqual([2, 0, 2])
    // A second source (the pet's bonus) adds up instead of being cut again.
    expect(withPassives(combat, { ap: 1 }).ap).toBe(14)
    // A penalty comes off the 12 in use, not off the excess.
    expect(withPassives(capped, { ap: -1 }).ap).toBe(11)
    expect(withPassives(gear(effect('AP', 2)), { ap: 2 }).ap).toBe(11)
  })

  it('withPassives still cuts at a cap an item lowers, when combat passives add or remove AP/MP', () => {
    const build: BuildInput = {
      class: 'iop', level: 200, allocated: zeroChars, scrolled: noScrolls, sets: [],
      items: [{ ankama_id: 1, set_id: null, slot: 'cape', effects: [effect('AP', 3), effect('AP Max.', 7), effect('MP Max.', 4)] }],
    }
    const stats = computeStats(build)
    expect(withPassives(stats, { ap: 2, mp: 3 }).ap).toBe(7)
    expect(withPassives(stats, { ap: -5 }).ap).toBe(5)
    expect(withPassives(stats, { mp: 3 }).mp).toBe(4)
  })
})

describe('Primordial set and its linked Dofus', () => {
  const fixture = (id: number, stat: string, value: number) => {
    const dofus = PRIMORDIAL_DOFUS[id]
    const set = { ankama_id: id, items: [1, 2, 3], bonuses: { 2: [effect(stat, value)], 3: [effect(stat, value), effect('AP', 1)] } }
    const piece = (pieceId: number) => ({ ankama_id: pieceId, effects: [], set_id: set.ankama_id, slot: 'hat' })
    const item = { ankama_id: dofus, effects: [effect(stat, value)], set_id: null, slot: 'dofus' }
    const build: BuildInput = { class: 'iop', level: 200, allocated: zeroChars, scrolled: noScrolls, items: [piece(1), piece(2)], sets: [set] }
    return { set, build, item, piece }
  }

  it.each([
    [1119, 'Power', 80, 'power'],
    [1120, 'Vitality', 200, 'vitality'],
    [1121, 'AP', 1, 'apRaw'],
    [1122, '% Critical', 10, 'critChance'],
    [1123, '% Air Resistance', 4, 'airResPercentRaw'],
    [1124, 'Dodge', 40, 'dodge'],
  ] as const)('stacks the set\'s native stat with the worn Dofus\'s own for set %s', (id, stat, value, key) => {
    const { build, item, piece } = fixture(id, stat, value)
    // Ochre's three-piece tier contains both its native AP and the extra AP.
    if (stat === 'AP') build.sets[0].bonuses[3] = [effect('AP', 2)]
    const without = computeStats(build)
    const withDofus = computeStats({ ...build, items: [...build.items, item] })
    // Tested in game: 2 Guira pieces + Crimson Dofus give 160 Power.
    expect(withDofus[key]).toBe(without[key] + value)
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
    const state = { '739.0': 3 }
    expect(passiveBonus([1, 2], state, build.sets)).toEqual(passiveBonus([739], state, [set]))
    expect(passiveBonus([1, 2, 739], state, build.sets)).toEqual(passiveBonus([739], state, [set]))
    expect(passiveBonus([1], state, build.sets)).toEqual({})
    expect(passiveBonus([build.items[0].ankama_id], state)).toEqual({})
    void item
  })
})
