import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useBuildStore, useDracorunes, applyDracorune, type BuildSnapshot } from '../buildStore.ts'

// Dracorunas (3.8): this file's applyDracorune/reset-cleanup tests exercise the
// gated path directly, same pattern as dracoforgeGate.test.ts — the sibling
// gate-closed tests elsewhere already prove today's real version leaves it inert.
vi.mock('../../data/gameVersion.ts', () => ({ DOFUS_GAME_VERSION: '3.8.0.0' }))
import { encodeBuild, decodeBuild } from '@/features/share/codec.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { AllocatedCharacteristics, ScrolledCharacteristics } from '@/engine/types.ts'

const item = (id: number, slot: string, extra: Partial<AppItem> = {}): AppItem =>
  ({ ankama_id: id, name: `Item ${id}`, level: 1, type: 'Misc', slot, effects: [], set_id: null, image_url: null, ...extra })

const SET_RING   = item(10, 'ring', { set_id: 5, type: 'Ring' })
const PLAIN_RING = item(11, 'ring', { type: 'Ring' })
const PRYSMA_A   = item(20, 'dofus', { type: 'Prysmaradite' })
const PRYSMA_B   = item(21, 'dofus', { type: 'Prysmaradite' })
const DOFUS      = item(22, 'dofus', { type: 'Dofus' })
const HAT        = item(30, 'hat', { effects: [{ stat: 'Vitality', min: 100, max: 100 }] })
const DRACO_HAT  = item(31, 'hat', { effects: [{ stat: 'Strength', min: 60, max: 80 }, { stat: 'Earth Damage', min: 10, max: 10 }] })
const DRACO_RING = item(32, 'ring', { effects: [{ stat: 'Water Damage', min: 16, max: 20 }] })
const VETOED_RING = item(19985, 'ring', {
  effects: [...DRACO_RING.effects, { stat: 'Dracorune not possible', min: 0, max: 0, effect_id: 539 }],
})
const WATER_TO_AIR = { kind: 'element', from: 'water', to: 'air' } as const
const EARTH_TO_AIR = { kind: 'element', from: 'earth', to: 'air' } as const
const WEAPON_A   = item(40, 'weapon')
const WEAPON_B   = item(41, 'weapon')
const SETS: AppSet[] = [{ ankama_id: 5, name: 'S', items: [10], bonuses: {} }]

const store = () => useBuildStore.getState()
const ZERO = { vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0 } as AllocatedCharacteristics
const NONE = { vitality: false, wisdom: false, strength: false, intelligence: false, chance: false, agility: false } as ScrolledCharacteristics

beforeEach(() => {
  store().reset()
  store().setEquipment([SET_RING, PLAIN_RING, PRYSMA_A, PRYSMA_B, DOFUS, HAT, DRACO_HAT, DRACO_RING, VETOED_RING, WEAPON_A, WEAPON_B])
  store().setSetsData(SETS)
  store().setClass('iop')
})

describe('equipping follows the game rules', () => {
  it('the same set ring moves instead of being worn twice', () => {
    store().equipItem('ring1', SET_RING.ankama_id)
    store().equipItem('ring2', SET_RING.ankama_id)
    expect(store().equipped.ring1).toBeUndefined()
    expect(store().equipped.ring2).toBe(SET_RING.ankama_id)
  })

  it('a saved build with the same set ring twice keeps one, without the other runes', () => {
    const saved = { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [null, null, null, SET_RING.ankama_id, SET_RING.ankama_id], r: { ring1: { AP: 1 }, ring2: { MP: 1 } }, fn: { ring2: 'Smith' } } as BuildSnapshot
    const once = { equipped: { ring1: SET_RING.ankama_id }, runes: { ring1: { AP: 1 }, ring2: {} }, forjamagoNames: { ring2: '' } }
    store().applySnapshot(saved)
    expect(store()).toMatchObject(once)
    expect(store().stats!.mp).toBe(3)

    // The same when the build arrives before the catalog.
    const catalog = store()._equipment
    store().setEquipment([])
    store().applySnapshot(saved)
    store().setEquipment(catalog)
    expect(store()).toMatchObject(once)
    expect(store().equipped.ring2).toBeUndefined()

    store().applySnapshot({ ...saved, e: [null, null, null, PLAIN_RING.ankama_id, PLAIN_RING.ankama_id] })
    expect(store().equipped).toEqual({ ring1: PLAIN_RING.ankama_id, ring2: PLAIN_RING.ankama_id })
    expect(store().runes).toEqual({ ring1: { AP: 1 }, ring2: { MP: 1 } })
  })

  it('moving the ring to the other slot leaves no runes or signature behind', () => {
    for (const move of [() => store().equipItem('ring2', SET_RING.ankama_id), () => store().equipMultiple([{ slot: 'ring2', ankama_id: SET_RING.ankama_id }])]) {
      store().equipItem('ring1', SET_RING.ankama_id)
      store().setRune('ring1', 'AP', 1)
      store().setForjamagoName('ring1', 'Smith')
      move()
      expect(store().equipped).toEqual({ ring2: SET_RING.ankama_id })
      expect([store().runes.ring1, store().forjamagoNames.ring1]).toEqual([{}, ''])
    }
  })

  it('a ring outside any set can be worn twice', () => {
    store().equipItem('ring1', PLAIN_RING.ankama_id)
    store().equipItem('ring2', PLAIN_RING.ankama_id)
    expect(store().equipped.ring1).toBe(PLAIN_RING.ankama_id)
    expect(store().equipped.ring2).toBe(PLAIN_RING.ankama_id)
  })

  it('only one Prysmaradite at a time, always in the first Dofus slot', () => {
    store().equipItem('dofus1', PRYSMA_A.ankama_id)
    store().equipItem('dofus2', DOFUS.ankama_id)
    store().equipItem('dofus3', PRYSMA_B.ankama_id)
    expect(store().equipped.dofus1).toBe(PRYSMA_B.ankama_id)
    expect(store().equipped.dofus2).toBe(DOFUS.ankama_id)
    expect(store().equipped.dofus3).toBeUndefined()
  })

  it('a Prysmaradite picked for another Dofus slot swaps into the first one', () => {
    store().equipItem('dofus1', DOFUS.ankama_id)
    store().equipItem('dofus4', PRYSMA_A.ankama_id)
    expect(store().equipped.dofus1).toBe(PRYSMA_A.ankama_id)
    expect(store().equipped.dofus4).toBe(DOFUS.ankama_id)
  })

  it('a Prysmaradite cannot be dragged out of the first Dofus slot', () => {
    store().equipItem('dofus1', PRYSMA_A.ankama_id)
    store().equipItem('dofus2', DOFUS.ankama_id)
    store().swapSlots('dofus1', 'dofus2')
    expect(store().equipped.dofus1).toBe(PRYSMA_A.ankama_id)
    expect(store().equipped.dofus2).toBe(DOFUS.ankama_id)
  })

  it('equipMultiple applies the same rules', () => {
    store().equipMultiple([{ slot: 'ring1', ankama_id: SET_RING.ankama_id }, { slot: 'ring2', ankama_id: SET_RING.ankama_id }])
    expect(store().equipped.ring1).toBeUndefined()
    expect(store().equipped.ring2).toBe(SET_RING.ankama_id)
  })

  it('re-picking the item already in the slot keeps its forgemagie', () => {
    store().equipItem('hat', HAT.ankama_id)
    store().setRune('hat', 'Vitality', 50)
    store().setForjamagoName('hat', 'Smith')
    store().equipItem('hat', HAT.ankama_id)
    expect(store().runes.hat).toEqual({ Vitality: 50 })
    expect(store().forjamagoNames.hat).toBe('Smith')
  })

  it("a companion's legendary bonus belongs to that companion, not the slot", () => {
    const KRAMKRAM = item(50, 'companion', { type: 'Petsmount' })
    const OTHER    = item(51, 'companion', { type: 'Petsmount' })
    store().setEquipment([SET_RING, PLAIN_RING, PRYSMA_A, PRYSMA_B, DOFUS, HAT, WEAPON_A, WEAPON_B, KRAMKRAM, OTHER])
    store().equipItem('companion', KRAMKRAM.ankama_id)
    store().setLegendaryBonus('poukachi.thoronduddleswell', 1)
    // Swapping in a different companion drops the old companion's bonus pick.
    store().equipItem('companion', OTHER.ankama_id)
    expect(store().legendaryBonus).toBeNull()
    store().setLegendaryBonus('poukachi.thoronduddleswell', 1)
    // Unequipping it entirely does too.
    store().unequipItem('companion')
    expect(store().legendaryBonus).toBeNull()
    // Re-picking the same companion, unlike a different one, keeps it.
    store().equipItem('companion', OTHER.ankama_id)
    store().setLegendaryBonus('poukachi.thoronduddleswell', 1)
    store().equipItem('companion', OTHER.ankama_id)
    expect(store().legendaryBonus).toEqual({ id: 'poukachi.thoronduddleswell', value: 1 })
    // Changing some OTHER slot never touches it.
    store().equipItem('hat', HAT.ankama_id)
    expect(store().legendaryBonus).toEqual({ id: 'poukachi.thoronduddleswell', value: 1 })
  })
})

describe('a piece the game does not magesmith', () => {
  const FIXED = item(60, 'hat', { enhanceable: false, effects: DRACO_HAT.effects })
  beforeEach(() => store().setEquipment([FIXED, HAT]))

  it('takes no rune, exo, transcendence or Dracorune', () => {
    store().equipItem('hat', FIXED.ankama_id)
    store().setRune('hat', 'Vitality', 50)
    store().setExotic('hat', 'Vitality', 100)
    applyDracorune('hat', EARTH_TO_AIR)
    expect(store().runes.hat).toEqual({})
    expect(useDracorunes.getState().applied).toEqual({})
  })

  it('keeps the runes and Dracorune of a saved build until the player removes them', () => {
    const saved = { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [FIXED.ankama_id], r: { hat: { Vitality: 50, Strength: 5 } }, dr: { hat: { i: FIXED.ankama_id, k: 'element', f: 'earth', t: 'air' } } } as BuildSnapshot
    store().applySnapshot(saved)
    expect(store().runes.hat).toEqual({ Vitality: 50, Strength: 5 })
    expect(useDracorunes.getState().applied.hat?.itemId).toBe(FIXED.ankama_id)
    applyDracorune('hat', null)
    store().setRune('hat', 'Vitality', 20)
    store().clearRune('hat', 'Strength')
    expect(store().runes.hat).toEqual({ Vitality: 20 })
  })
})

describe('stats', () => {
  it('runes left on an empty slot add nothing', () => {
    store().equipItem('hat', HAT.ankama_id)
    store().setRune('hat', 'Vitality', 50)
    const withRune = store().stats!.vitality
    store().setEquipped({})
    expect(store().stats!.vitality).toBe(withRune - 150)
    expect(store().runes.hat).toEqual({ Vitality: 50 })
  })
})

describe('build name', () => {
  it('cutting at 60 characters never splits an emoji (share link keeps encoding)', () => {
    store().setBuildName(`${'a'.repeat(59)}😀😀`)
    expect(Array.from(store().buildName)).toHaveLength(60)
    expect(() => encodeBuild(store())).not.toThrow()
  })

  it('renaming keeps the computed stats: the name never feeds them', () => {
    store().setClass('iop')
    const stats = store().stats
    expect(stats).not.toBeNull()
    store().setBuildName('Renamed')
    expect(store().buildName).toBe('Renamed')
    expect(store().stats).toBe(stats)
  })
})

describe('applySnapshot', () => {
  it.each([85, 68, 50])('preserves a saved %i%% conversion through loading and sharing', ratio => {
    store().applySnapshot({
      v: 1, c: 'iop', l: 200, a: [], s: 0, e: [],
      wt: { weapon: { el: 'water', r: ratio } },
    })
    expect(store().weaponTransforms.weapon).toEqual({ element: 'water', ratio })
    const shared = encodeBuild(store())
    store().reset()
    store().applySnapshot(decodeBuild(shared)!)
    expect(store().weaponTransforms.weapon).toEqual({ element: 'water', ratio })
  })

  it('preserves an applied Dracorune through loading and sharing', () => {
    store().equipItem('hat', DRACO_HAT.ankama_id)
    applyDracorune('hat', { kind: 'element', from: 'earth', to: 'air' })
    expect(useDracorunes.getState().applied.hat).toEqual({ itemId: DRACO_HAT.ankama_id, rune: { kind: 'element', from: 'earth', to: 'air' } })
    const shared = encodeBuild(store())
    store().reset()
    expect(useDracorunes.getState().applied.hat).toBeUndefined()
    store().applySnapshot(decodeBuild(shared)!)
    expect(useDracorunes.getState().applied.hat).toEqual({ itemId: DRACO_HAT.ankama_id, rune: { kind: 'element', from: 'earth', to: 'air' } })
  })

  it('drops a Dracorune whose slot now carries a different item', () => {
    store().equipItem('hat', DRACO_HAT.ankama_id)
    applyDracorune('hat', { kind: 'element', from: 'earth', to: 'air' })
    const shared = encodeBuild(store())
    store().reset()
    store().equipItem('hat', HAT.ankama_id)
    const snap = decodeBuild(shared)!
    snap.e[0] = HAT.ankama_id // slot 'hat' is index 0 in SNAPSHOT_SLOT_IDS
    store().applySnapshot(snap)
    expect(useDracorunes.getState().applied.hat).toBeUndefined()
  })

  it.each([true, false])('keeps regular forgemagie but drops a vetoed conversion from an old link (catalog ready: %s)', ready => {
    const equipment = store()._equipment
    if (!ready) store().setEquipment([])
    store().applySnapshot({
      v: 1, c: 'iop', l: 200, a: [], s: 0, e: [null, null, null, VETOED_RING.ankama_id, DRACO_RING.ankama_id],
      r: { ring1: { MP: 1 } },
      dr: {
        ring1: { i: VETOED_RING.ankama_id, k: 'element', f: 'water', t: 'air' },
        ring2: { i: DRACO_RING.ankama_id, k: 'element', f: 'water', t: 'air' },
      },
    })
    if (!ready) store().setEquipment(equipment)
    expect(store().stats).toMatchObject({ airDamage: 20, waterDamage: 20, mp: 4 })
    expect(useDracorunes.getState().applied).toEqual({ ring2: { itemId: DRACO_RING.ankama_id, rune: WATER_TO_AIR } })
    expect(decodeBuild(encodeBuild(store()))?.dr?.ring1).toBeUndefined()
    store().setRune('ring1', 'Vitality', 10)
    expect(store().runes.ring1).toEqual({ MP: 1, Vitality: 10 })
  })

  it('a malformed snapshot is normalized instead of crashing', () => {
    expect(() => store().applySnapshot({ v: 1, c: 'iop', a: [-1] } as unknown as BuildSnapshot)).not.toThrow()
    expect(store().allocated.vitality).toBe(0)
    expect(store().level).toBe(200)
  })
})

describe('applyForgeResult', () => {
  const result = {
    equipped: { weapon: WEAPON_B.ankama_id, hat: HAT.ankama_id },
    allocated: ZERO, scrolled: NONE,
    exo: { hat: 'ap' as const },
    runes: { weapon: { stat: 'Strength', value: 20 } },
  }

  it('loads gear, exo and transcendence runes in one update', () => {
    let updates = 0
    const unsub = useBuildStore.subscribe(() => { updates++ })
    store().applyForgeResult(result, new Set())
    unsub()
    expect(updates).toBe(1)
    expect(store().equipped).toEqual(result.equipped)
    expect(store().runes.hat).toEqual({ AP: 1 })
    expect(store().runes.weapon).toEqual({ 'exo:Strength': 20 })
  })

  it('counts and serializes a new Dracorune in the same update as its ring exo', () => {
    store().equipItem('ring1', DRACO_RING.ankama_id)
    store().setRune('ring1', 'MP', 1)
    expect(store().stats).toMatchObject({ airDamage: 0, waterDamage: 20, mp: 4 })
    const snapshots: string[] = []
    const unsubscribe = useBuildStore.subscribe(state => snapshots.push(encodeBuild(state)))
    store().applyForgeResult({
      ...result,
      equipped: { ring1: DRACO_RING.ankama_id },
      exo: { ring1: 'mp' },
      runes: {},
      dracorunes: { ring1: { itemId: DRACO_RING.ankama_id, rune: WATER_TO_AIR } },
    }, new Set())
    unsubscribe()
    expect(store().stats).toMatchObject({ airDamage: 20, waterDamage: 0, mp: 4 })
    expect(snapshots).toHaveLength(1)
    const saved = decodeBuild(snapshots[0])!
    expect(saved.dr?.ring1).toEqual({ i: DRACO_RING.ankama_id, k: 'element', f: 'water', t: 'air' })
    expect(saved.r?.ring1).toEqual({ MP: 1 })
    store().reset()
    store().applySnapshot(saved)
    expect(store().stats).toMatchObject({ airDamage: 20, waterDamage: 0, mp: 4 })
  })

  it('preserves a kept conversion and replaces the old one in an unlocked slot with the same item', () => {
    store().equipItem('hat', DRACO_HAT.ankama_id)
    store().equipItem('ring1', DRACO_RING.ankama_id)
    applyDracorune('hat', EARTH_TO_AIR)
    applyDracorune('ring1', WATER_TO_AIR)
    store().applyForgeResult({
      ...result,
      equipped: { hat: DRACO_HAT.ankama_id, ring1: DRACO_RING.ankama_id },
      exo: {},
      runes: {},
    }, new Set(['hat']))
    expect(useDracorunes.getState().applied).toEqual({ hat: { itemId: DRACO_HAT.ankama_id, rune: EARTH_TO_AIR } })
    expect(store().stats).toMatchObject({ airDamage: 10, waterDamage: 20 })
  })

  it('resets the weapon transform and craftsman name of a slot whose item changed', () => {
    store().equipItem('weapon', WEAPON_A.ankama_id)
    store().setWeaponTransform('weapon', { element: 'fire', ratio: 85 })
    store().setForjamagoName('weapon', 'Smith')
    store().applyForgeResult(result, new Set())
    expect(store().weaponTransforms.weapon).toBeNull()
    expect(store().forjamagoNames.weapon).toBe('')
  })

  it('leaves locked slots untouched', () => {
    store().equipItem('hat', HAT.ankama_id)
    store().setRune('hat', 'Vitality', 50)
    store().applyForgeResult(result, new Set(['hat']))
    expect(store().runes.hat).toEqual({ Vitality: 50 })
  })

  it('moves a Prysmaradite the Forger put elsewhere into the first Dofus slot', () => {
    store().applyForgeResult({ ...result, equipped: { dofus1: DOFUS.ankama_id, dofus3: PRYSMA_A.ankama_id } }, new Set())
    expect(store().equipped.dofus1).toBe(PRYSMA_A.ankama_id)
    expect(store().equipped.dofus3).toBe(DOFUS.ankama_id)
  })

  it('leaves it where it is when the first Dofus slot is locked', () => {
    store().applyForgeResult({ ...result, equipped: { dofus1: DOFUS.ankama_id, dofus3: PRYSMA_A.ankama_id } }, new Set(['dofus1']))
    expect(store().equipped.dofus1).toBe(DOFUS.ankama_id)
  })
})

describe('combat passives', () => {
  it('setPassive clamps to the control and 0 turns it off', () => {
    store().setPassive('739.0', 42)
    expect(store().passives).toEqual({ '739.0': 10 })
    store().setPassive('739.0', 0)
    expect(store().passives).toEqual({})
    store().setPassive('not-a-control', 3)
    expect(store().passives).toEqual({})
  })

  it('travels with the build: share link, applySnapshot, reset', () => {
    store().setPassive('18043.0', 2)
    const encoded = encodeBuild(store())
    store().reset()
    expect(store().passives).toEqual({})
    const snap = decodeBuild(encoded)!
    store().applySnapshot(snap)
    expect(store().passives).toEqual({ '18043.0': 2 })
  })

  it('never changes the gear stats', () => {
    store().equipItem('hat', HAT.ankama_id)
    const before = store().stats
    store().setPassive('739.0', 10)
    expect(store().stats).toBe(before)
  })
})
