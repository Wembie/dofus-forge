import { describe, expect, it } from 'vitest'
import type { AppSpell, AppSpellEffect, AppSpellLevel } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { calcDamage } from '@/features/spells/spellDamage.ts'
import { classElements, damageSpell, damageSpells, damageWire, orderSpells, spellHits } from '../forgeDamage.ts'
import { makeDefaultConfig, parseConfig, sanitizeDamage, toWireConfig } from '../forgeConfig.ts'
import { decodeOrder, encodeOrder } from '../forgeShare.ts'
import type { ForgeDamage } from '../types.ts'

const hit = (element: AppSpellEffect['element'], min: number, max: number, extra: Partial<AppSpellEffect> = {}): AppSpellEffect =>
  ({ element, min, max, kind: 'damage', ...extra })

function spell(id: number, element: AppSpell['element'], level: Partial<AppSpellLevel>): AppSpell {
  return {
    id, name: `spell ${id}`, element, is_variant: false, image_url: null,
    levels: [{ grade: 6, ap: 4, minRange: 1, maxRange: 8, maxPerTurn: 2, critChance: 15, effects: [], ...level }],
  }
}

function stats(over: Partial<StatBlock> = {}): StatBlock {
  return {
    strength: 0, intelligence: 0, chance: 0, agility: 0, power: 0, damage: 0, bestElemDamage: 0,
    critDamage: 0, critChance: 0, earthDamage: 0, fireDamage: 0, waterDamage: 0, airDamage: 0, neutralDamage: 0,
    spellDamagePercent: 0, weaponDamagePercent: 0, meleeDamagePercent: 0, rangedDamagePercent: 0,
    ...over,
  } as StatBlock
}

describe('damage mode spells', () => {
  it('keep the instant hits the sheet adds up, each with its critical twin', () => {
    const s = damageSpell(spell(1, 'fire', {
      // An AoE line twice, a poison tick and a branch that needs a state.
      effects: [hit('fire', 14, 17), hit('fire', 14, 17), hit('fire', 20, 22, { kind: 'poison' }), hit('fire', 40, 44, { condition: { kind: 'shield' } })],
      critEffects: [hit('fire', 18, 21), hit('fire', 18, 21), hit('fire', 25, 27, { kind: 'poison' }), hit('fire', 50, 54)],
    }), 200)!
    expect(s.normal).toEqual([{ element: 'fire', min: 14, max: 17 }])
    expect(s.crit).toEqual([{ element: 'fire', min: 18, max: 21 }])
    expect(s.critChance).toBe(15)
  })

  it('read a fixed value as min..min, add simultaneous steal and damage, and drop what cannot crit', () => {
    const s = damageSpell(spell(2, 'air', {
      critChance: 0,
      effects: [hit('air', 20, 0), hit('air', 30, 34, { kind: 'steal' })],
    }), 200)!
    expect(s.normal).toEqual([{ element: 'air', min: 20, max: 20 }, { element: 'air', min: 30, max: 34 }])
    expect(s.crit).toEqual([])
    expect(s.critChance).toBe(0)
  })

  it('leave out support spells and random-element ones', () => {
    expect(damageSpell(spell(3, 'neutral', { effects: [{ element: 'neutral', min: 2, max: 0, kind: 'push' }] }), 200)).toBeNull()
    expect(damageSpell(spell(4, 'mixed', { effects: [hit('fire', 10, 12)] }), 200)).toBeNull()
  })

  it('average the spells touching a chosen element, minus the ones left out', () => {
    const catalog = damageSpells([
      spell(10, 'earth', { effects: [hit('earth', 30, 34)] }),
      spell(11, 'fire', { effects: [hit('fire', 20, 24)] }),
      spell(12, 'earth', { effects: [hit('earth', 10, 12), hit('fire', 10, 12)] }),
    ], 200)
    expect(classElements(catalog)).toEqual(['earth', 'fire'])
    const damage: ForgeDamage = { on: true, elements: ['fire'], hit: 'expected', excluded: [11] }
    expect(orderSpells(catalog, damage).map(s => s.spell.id)).toEqual([12])
    const wire = damageWire(orderSpells(catalog, { ...damage, excluded: [] }), 'crit')!
    expect(wire.hit).toBe('crit')
    expect(wire.spells[0]).toEqual({ weight: 1, critChance: 0, range: 'ranged', normal: [{ element: 'fire', base: 22 }], crit: [] })
    expect(damageWire([], 'normal')).toBeNull()
  })

  it("show a piece's exact hits, as the spells sheet computes them", () => {
    const s = damageSpell(spell(20, 'earth', { minRange: 1, maxRange: 1, effects: [hit('earth', 30, 34)], critEffects: [hit('earth', 36, 41)] }), 200)!
    const st = stats({ strength: 600, power: 80, earthDamage: 40, critDamage: 30, critChance: 35, meleeDamagePercent: 10, spellDamagePercent: 6 })
    const h = spellHits(s, st, 'expected')
    const mods = { kindPct: 6, rangePct: 10 }
    expect(h.normal).toEqual([calcDamage(30, 'earth', st, mods), calcDamage(34, 'earth', st, mods)])
    expect(h.crit).toEqual([calcDamage(36, 'earth', st, mods, 30), calcDamage(41, 'earth', st, mods, 30)])
    expect(h.critPct).toBe(50)
    const mid = (r: number[]) => (r[0] + r[1]) / 2
    expect(h.average).toBeCloseTo(mid(h.normal) / 2 + mid(h.crit!) / 2)
    expect(spellHits(s, st, 'normal').average).toBe(mid(h.normal))
  })
})

describe('damage mode in the order', () => {
  it('is off by default, survives a save and a shared code, and rejects junk', () => {
    expect(makeDefaultConfig().damage).toEqual({ on: false, elements: [], hit: 'expected', excluded: [] })
    const damage: ForgeDamage = { on: true, elements: ['water', 'air'], hit: 'crit', excluded: [7, 9] }
    expect(parseConfig(JSON.parse(JSON.stringify({ ...makeDefaultConfig(), lockedSlots: [], damage }))).damage).toEqual(damage)
    expect(decodeOrder(encodeOrder({ ...makeDefaultConfig(), damage }, { required: [], banned: [] }, null))!.config.damage).toEqual(damage)
    expect(sanitizeDamage({ on: 'yes', elements: ['earth', 'light'], hit: 'huge', excluded: [3, -1, 2.5, 3] }))
      .toEqual({ on: false, elements: ['earth'], hit: 'expected', excluded: [3] })
  })

  it('sends the engine the spells only when asked', () => {
    expect(toWireConfig(makeDefaultConfig(), 96, 200).damage).toBeNull()
    const spells = { hit: 'normal' as const, spells: [{ weight: 1 }] }
    expect(toWireConfig(makeDefaultConfig(), 96, 200, undefined, [], spells).damage).toBe(spells)
  })
})
