import { afterEach, describe, expect, it } from 'vitest'
import type { AppItem } from '@/data/loaders.ts'
import { ALL_SLOTS, useBuildStore, useDracorunes, type BuildSnapshot } from '@/store/buildStore.ts'
import { useCompareStore } from '@/store/compareStore.ts'
import { snapshotStats } from '../snapshotStats.ts'

const HAT = { ankama_id: 1, name: 'Hat', level: 200, type: 'Hat', slot: 'hat', effects: [], set_id: null, image_url: null } as unknown as AppItem
const equipment = [HAT]

function snapshot(r?: BuildSnapshot['r']): BuildSnapshot {
  const e = ALL_SLOTS.map(slot => (slot === 'hat' ? HAT.ankama_id : null))
  return { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e, r }
}

describe('snapshotStats', () => {
  it('counts the magesmithy of a saved build: runes and the transcendence (exo) rune', () => {
    const plain = snapshotStats(snapshot(), equipment, [])!
    const forged = snapshotStats(snapshot({ hat: { Vitality: 50, 'exo:AP': 1 } }), equipment, [])!
    expect(forged.ap).toBe(plain.ap + 1)
    expect(forged.maxHp).toBe(plain.maxHp + 50)
  })

  it('ignores runes left on an empty slot', () => {
    const plain = snapshotStats(snapshot(), equipment, [])!
    const stray = snapshotStats(snapshot({ cape: { 'exo:MP': 1 } }), equipment, [])!
    expect(stray.mp).toBe(plain.mp)
  })
})

describe('snapshotStats with Dracorunes', () => {
  // Fire -> Water on the cape: Intelligence, fire damage and fire % resistance move to water.
  const CAPE = {
    ankama_id: 2, name: 'Cape', level: 200, type: 'Cloak', slot: 'cape', set_id: null, image_url: null,
    effects: [{ stat: 'Intelligence', min: 190, max: 190 }, { stat: 'Fire Damage', min: 22, max: 22 }, { stat: 'Vitality', min: 300, max: 300 }],
  } as unknown as AppItem
  const VETOED = { ...CAPE, ankama_id: 3, effects: [...CAPE.effects, { stat: 'Dracorune not possible', min: 0, max: 0, effect_id: 539 }] } as unknown as AppItem
  const gear = [CAPE, VETOED]
  const build = (item: AppItem, dr?: BuildSnapshot['dr']): BuildSnapshot => ({
    v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: ALL_SLOTS.map(slot => (slot === 'cape' ? item.ankama_id : null)), dr,
  })
  const toWater: BuildSnapshot['dr'] = { cape: { i: CAPE.ankama_id, k: 'element', f: 'fire', t: 'water' } }

  afterEach(() => {
    useDracorunes.setState({ applied: {} })
    useBuildStore.getState().reset()
  })

  it("applies the build's own conversion", () => {
    const plain = snapshotStats(build(CAPE), gear, [])!
    const converted = snapshotStats(build(CAPE, toWater), gear, [])!
    expect(converted.intelligence).toBe(plain.intelligence - 190)
    expect(converted.chance).toBe(plain.chance + 190)
    expect(converted.fireDamage).toBe(plain.fireDamage - 22)
    expect(converted.waterDamage).toBe(plain.waterDamage + 22)
    expect(converted.maxHp).toBe(plain.maxHp)
  })

  it('ignores whatever the planner has staged', () => {
    const expected = snapshotStats(build(CAPE, toWater), gear, [])!
    useDracorunes.setState({ applied: { cape: { itemId: CAPE.ankama_id, rune: { kind: 'element', from: 'fire', to: 'air' } } } })
    expect(snapshotStats(build(CAPE, toWater), gear, [])).toEqual(expected)
    expect(snapshotStats(build(CAPE), gear, [])!.agility).toBe(expected.agility)
  })

  it('matches the planner, and the compare view, for the same build', () => {
    const snap = build(CAPE, toWater)
    useBuildStore.getState().setEquipment(gear)
    useBuildStore.getState().applySnapshot(snap)
    expect(snapshotStats(snap, gear, [])).toEqual(useBuildStore.getState().stats)
    useCompareStore.getState().loadBuild(snap, 'B', gear, [])
    expect(useCompareStore.getState().statsB).toEqual(useBuildStore.getState().stats)
  })

  it('skips a conversion on an item the game marks incompatible, or on another item', () => {
    const plain = snapshotStats(build(VETOED), gear, [])!
    expect(snapshotStats(build(VETOED, { cape: { i: VETOED.ankama_id, k: 'element', f: 'fire', t: 'water' } }), gear, [])).toEqual(plain)
    expect(snapshotStats(build(VETOED, toWater), gear, [])).toEqual(plain)
  })
})
