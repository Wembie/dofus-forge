import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { AppItem } from '@/data/loaders.ts'
import type { AppSpell, AppSpellEffect, AppSpellLevel, ClassSpells } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { weaponMods } from '@/features/spells/spellCalc.ts'
import { weaponAttackEffects, weaponDamageRows } from '@/features/spells/weaponRows.ts'
import { NO_STATS, chargeTierHits, damageSpell, spellHits, type DamageSpell } from '../forgeDamage.ts'
import { buffSpell, comboDamage, weaponDamageSpell } from '../comboSim.ts'

const hit = (element: AppSpellEffect['element'], min: number, max: number, extra: Partial<AppSpellEffect> = {}): AppSpellEffect =>
  ({ element, min, max, kind: 'damage', ...extra })
const buff = (spellId: number, min: number, extra: Partial<AppSpellEffect> = {}): AppSpellEffect =>
  ({ element: 'neutral', min, max: 0, kind: 'spell_buff', spellId, stack: 0, ...extra })

function spell(id: number, element: AppSpell['element'], level: Partial<AppSpellLevel>): AppSpell {
  return {
    id, name: `spell ${id}`, element, is_variant: false, image_url: null,
    levels: [{ grade: 6, ap: 4, minRange: 1, maxRange: 8, maxPerTurn: 0, critChance: 15, effects: [], ...level }],
  }
}

const STATS: StatBlock = {
  ...NO_STATS, strength: 800, intelligence: 350, agility: 120, power: 90, earthDamage: 40, fireDamage: 25, airDamage: 10, neutralDamage: 40,
  critChance: 35, critDamage: 30, spellDamagePercent: 12, weaponDamagePercent: 15, meleeDamagePercent: 8, rangedDamagePercent: 5,
}

const mid = (r: [number, number]) => (r[0] + r[1]) / 2
const classSpells = (slug: string) => (JSON.parse(readFileSync(join('public/data/en/spells', `${slug}.json`), 'utf-8')) as ClassSpells).spells

const KAISER = {
  ankama_id: 999001, name: 'Kaiser', image_url: null, ap_cost: 4, crit_chance: 30, crit_bonus: 6, min_range: 1, max_range: 1, max_per_turn: 2,
  effects: [
    { stat: 'Neutral damage', min: 9, max: 11, effect_id: 195 },
    { stat: 'Earth damage', min: 20, max: 26, effect_id: 194 },
    { stat: 'AP', min: -1, max: 0, effect_id: 179 },
  ],
} as unknown as AppItem

const EARTH = damageSpell(spell(101, 'earth', { effects: [hit('earth', 30, 34)], critEffects: [hit('earth', 36, 40)] }), 200)!
const FIRE = damageSpell(spell(102, 'fire', { ap: 3, maxRange: 1, effects: [hit('fire', 18, 22)], critEffects: [hit('fire', 22, 26)] }), 200)!

describe('comboDamage without interactions', () => {
  it('is the sum of each cast\'s own hit, for every kind of hit', () => {
    for (const h of ['expected', 'normal', 'crit'] as const) {
      const r = comboDamage([{ spell: EARTH, times: 2 }, { spell: FIRE, times: 1 }], STATS, h)
      const earth = spellHits(EARTH, STATS, h).average
      const fire = spellHits(FIRE, STATS, h).average
      expect(r.perCast).toEqual([{ spellId: 101, damage: 2 * earth }, { spellId: 102, damage: fire }])
      expect(r.total).toBe(2 * earth + fire)
      expect(r.notes).toEqual([])
    }
  })

  it('is zero for an empty combo', () => {
    expect(comboDamage([], STATS, 'expected')).toEqual({ total: 0, perCast: [], notes: [] })
  })
})

describe('spells whose damage rises with each cast', () => {
  // Frozen Arrow: +5 base damage after each cast, twice at most.
  const frozen = damageSpell(spell(32435, 'water', {
    ap: 3, maxPerTurn: 3, effects: [hit('water', 20, 22), buff(32435, 5, { maxStack: 2, turns: 3 })], critEffects: [hit('water', 24, 26)],
  }), 200)!
  const tier = (bonus: number) => mid(chargeTierHits(frozen, bonus, STATS))

  it('adds the bonus to the later casts and stops at the game\'s limit', () => {
    const r = comboDamage([{ spell: frozen, times: 3 }], STATS, 'normal')
    expect(r.total).toBe(tier(0) + tier(5) + tier(10))
    const four = comboDamage([{ spell: frozen, times: 4 }], STATS, 'normal')
    expect(four.total).toBe(tier(0) + tier(5) + tier(10) + tier(10))
    expect(four.notes).toContainEqual({ key: 'fg_combo_note_over_turn', values: { spell: 'spell 32435', count: 4, max: 3 } })
  })

  it('carries the stacks across separate entries of the same spell', () => {
    const split = comboDamage([{ spell: frozen, times: 1 }, { spell: EARTH, times: 1 }, { spell: frozen, times: 2 }], STATS, 'normal')
    expect(split.perCast[2].damage).toBe(tier(5) + tier(10))
  })

  it('raises the critical lines too', () => {
    const r = comboDamage([{ spell: frozen, times: 2 }], STATS, 'crit')
    expect(r.perCast[0].damage).toBeGreaterThan(2 * spellHits(frozen, STATS, 'crit').average)
  })

  it('reads the real Frozen Arrow and stacks it', () => {
    const real = damageSpell(classSpells('cra').find(s => s.id === 32435)!, 200)!
    const one = comboDamage([{ spell: real, times: 1 }], STATS, 'expected').total
    const three = comboDamage([{ spell: real, times: 3 }], STATS, 'expected').total
    expect(three).toBeGreaterThan(3 * one)
  })

  it('leaves a charge from outside triggers uncharged unless told, with a note', () => {
    // Tumult: its damage rises for each enemy in the area, not with its casts.
    const tumult = damageSpell(spell(13144, 'fire', { maxPerTurn: 1, effects: [hit('fire', 30, 34), buff(13144, 20, { turns: 0 })] }), 200)!
    const bare = comboDamage([{ spell: tumult, times: 1 }], STATS, 'normal')
    expect(bare.total).toBe(spellHits(tumult, STATS, 'normal').average)
    expect(bare.notes[0].key).toBe('fg_combo_note_uncharged')
    const two = comboDamage([{ spell: tumult, times: 1, charges: 2 }], STATS, 'normal')
    expect(two.total).toBe(mid(chargeTierHits(tumult, 40, STATS)))
    expect(two.notes).toEqual([])
  })
})

describe('charged spells', () => {
  // Punitive Arrow: 24 at the first charge level, 32 at the second.
  const punitive = damageSpell(spell(32456, 'earth', {
    maxPerTurn: 1, effects: [hit('earth', 26, 28), buff(32456, 24, { stack: 1, turns: 1 }), buff(32456, 32, { stack: 2, turns: 1 })],
  }), 200)!

  it('deals each charge tier\'s hit, never above the last tier', () => {
    const at = (charges: number) => comboDamage([{ spell: punitive, times: 1, charges }], STATS, 'normal').total
    expect(at(0)).toBe(spellHits(punitive, STATS, 'normal').average)
    expect(at(1)).toBe(mid(chargeTierHits(punitive, 24, STATS)))
    expect(at(2)).toBe(mid(chargeTierHits(punitive, 32, STATS)))
    expect(at(5)).toBe(at(2))
  })

  it('does not charge by casting again in the same turn', () => {
    const r = comboDamage([{ spell: punitive, times: 2, charges: 1 }], STATS, 'normal')
    expect(r.total).toBe(2 * mid(chargeTierHits(punitive, 24, STATS)))
  })
})

describe('weapon hits and Weapon Skill', () => {
  const weapon = weaponDamageSpell(KAISER)!
  const skill = buffSpell(classSpells('common').find(s => s.id === 3506)!, 200)!

  it('reads Weapon Skill\'s Power from the data', () => {
    expect(skill.weaponPower).toBe(300)
    expect(skill.ap).toBe(2)
    expect(buffSpell(classSpells('common').find(s => s.id === 3506)!, 100)!.weaponPower).toBe(200)
  })

  it('hits like the weapon card', () => {
    const mods = weaponMods(STATS, 1)
    const rows = weaponDamageRows(weaponAttackEffects(KAISER, null), STATS, 6, mods, mods)
    const normal = mid([rows.reduce((t, r) => t + r.low, 0), rows.reduce((t, r) => t + r.high, 0)])
    const crit = mid([rows.reduce((t, r) => t + r.critLow, 0), rows.reduce((t, r) => t + r.critHigh, 0)])
    expect(comboDamage([{ spell: weapon, times: 1 }], STATS, 'normal').total).toBe(normal)
    expect(comboDamage([{ spell: weapon, times: 1 }], STATS, 'crit').total).toBe(crit)
    const p = (30 + STATS.critChance) / 100
    expect(comboDamage([{ spell: weapon, times: 1 }], STATS, 'expected').total).toBeCloseTo(normal * (1 - p) + crit * p)
  })

  it('counts Weapon Skill only on the weapon hits after it', () => {
    const mods = { ...weaponMods(STATS, 1), power: 300 }
    const rows = weaponDamageRows(weaponAttackEffects(KAISER, null), STATS, 6, mods, mods)
    const mastered = mid([rows.reduce((t, r) => t + r.low, 0), rows.reduce((t, r) => t + r.high, 0)])
    const plain = comboDamage([{ spell: weapon, times: 1 }], STATS, 'normal').total

    const before = comboDamage([{ spell: skill, times: 1 }, { spell: weapon, times: 2 }], STATS, 'normal')
    expect(before.perCast).toEqual([{ spellId: 3506, damage: 0 }, { spellId: 999001, damage: 2 * mastered }])
    const after = comboDamage([{ spell: weapon, times: 2 }, { spell: skill, times: 1 }], STATS, 'normal')
    expect(after.total).toBe(2 * plain)
    expect(before.total).toBeGreaterThan(after.total)
    expect(before.notes.some(n => n.key === 'fg_combo_note_weapon_skill_crit')).toBe(true)
  })

  it('does not lend its Power to spells', () => {
    const r = comboDamage([{ spell: skill, times: 1 }, { spell: EARTH, times: 1 }], STATS, 'expected')
    expect(r.total).toBe(spellHits(EARTH, STATS, 'expected').average)
  })

  it('answers Weapon Skill + weapon against weapon + another spell for the same AP', () => {
    // 6 AP either way: Weapon Skill (2) + Kaiser (4), or Kaiser (4) + a 2 AP spell.
    const jab = damageSpell(spell(103, 'earth', { ap: 2, maxRange: 1, effects: [hit('earth', 10, 12)], critEffects: [hit('earth', 13, 15)] }), 200)!
    const mastery = comboDamage([{ spell: skill, times: 1 }, { spell: weapon, times: 1 }], STATS, 'expected').total
    const spread = comboDamage([{ spell: weapon, times: 1 }, { spell: jab, times: 1 }], STATS, 'expected').total
    expect(mastery).not.toBe(spread)
    expect(mastery).toBeGreaterThan(comboDamage([{ spell: weapon, times: 1 }], STATS, 'expected').total)
  })

  it('returns null for an item without damage lines', () => {
    expect(weaponDamageSpell({ ...KAISER, effects: [{ stat: 'AP', min: -1, max: 0, effect_id: 179 }] })).toBeNull()
  })
})

describe('order sensitivity and text buffs', () => {
  const powerBuff: DamageSpell = {
    ...EARTH, spell: spell(13118, 'neutral', { ap: 3, effects: [], buffs: ['300 Power (3T)'] }), normal: [], crit: [], critChance: 0,
  }

  it('applies a granted buff only to the casts after it', () => {
    const first = comboDamage([{ spell: powerBuff, times: 1, grants: { power: 300 } }, { spell: EARTH, times: 1 }], STATS, 'expected')
    const last = comboDamage([{ spell: EARTH, times: 1 }, { spell: powerBuff, times: 1, grants: { power: 300 } }], STATS, 'expected')
    expect(first.total).toBe(spellHits(EARTH, { ...STATS, power: STATS.power + 300 }, 'expected').average)
    expect(last.total).toBe(spellHits(EARTH, STATS, 'expected').average)
    expect(first.total).toBeGreaterThan(last.total)
  })

  it('applies a grant once, and its repeats benefit from it', () => {
    const r = comboDamage([{ spell: EARTH, times: 2, grants: { damage: 50 } }], STATS, 'normal')
    const boosted = { ...STATS, earthDamage: STATS.earthDamage + 50, neutralDamage: STATS.neutralDamage + 50, fireDamage: STATS.fireDamage + 50, waterDamage: STATS.waterDamage + 50, airDamage: STATS.airDamage + 50 }
    expect(r.total).toBe(spellHits(EARTH, STATS, 'normal').average + spellHits(EARTH, boosted, 'normal').average)
  })

  it('notes a buff only described in text when the caller does not grant it', () => {
    const r = comboDamage([{ spell: powerBuff, times: 1 }, { spell: EARTH, times: 1 }], STATS, 'expected')
    expect(r.notes).toEqual([{ key: 'fg_combo_note_text_buff', values: { spell: 'spell 13118', buff: '300 Power (3T)' } }])
    expect(r.total).toBe(spellHits(EARTH, STATS, 'expected').average)
  })

  it('changes the total when a stacking spell moves around a buff', () => {
    const frozen = damageSpell(spell(32435, 'water', { ap: 3, maxPerTurn: 3, effects: [hit('water', 20, 22), buff(32435, 5, { maxStack: 2 })] }), 200)!
    const a = comboDamage([{ spell: frozen, times: 1 }, { spell: powerBuff, times: 1, grants: { power: 200 } }, { spell: frozen, times: 1 }], STATS, 'normal').total
    const b = comboDamage([{ spell: powerBuff, times: 1, grants: { power: 200 } }, { spell: frozen, times: 2 }], STATS, 'normal').total
    expect(b).toBeGreaterThan(a)
  })
})
