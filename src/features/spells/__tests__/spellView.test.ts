import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, expect } from 'vitest'
import type { AppItem } from '@/data/loaders.ts'
import type { ClassSpells } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { FIST, spellBuffIcon, spellView, weaponView, type SpellGroup } from '../spellView.ts'

function stats(over: Partial<StatBlock> = {}): StatBlock {
  return {
    strength: 0, intelligence: 0, chance: 0, agility: 0, power: 0,
    damage: 0, bestElemDamage: 0, critDamage: 0, critChance: 0, range: 0, pushbackDamage: 0,
    earthDamage: 0, fireDamage: 0, waterDamage: 0, airDamage: 0, neutralDamage: 0,
    weaponDamagePercent: 0, spellDamagePercent: 0, meleeDamagePercent: 0, rangedDamagePercent: 0,
    finalDamagePercent: 0,
    ...over,
  } as StatBlock
}

const VAMPIRE = {
  name: 'Vampire', ap_cost: 4, min_range: 1, max_range: 1, crit_chance: 20, crit_bonus: 4,
  effects: [
    { stat: 'Neutral steal', min: 10, max: 15 },
    { stat: 'Fire damage',   min: 7,  max: 9 },
  ],
} as unknown as AppItem

describe('weaponView', () => {
  it('heals half of each steal line, rounded down, and totals both kinds of hit', () => {
    const view = weaponView({ weapon: VAMPIRE, stats: stats(), transform: null, mastery: { active: false, normal: 0, crit: 0 } })
    expect(view.steal).toHaveLength(1)
    const [steal] = view.steal
    expect(steal.heal).toEqual([Math.floor(steal.low / 2), Math.floor(steal.high / 2)])
    expect(view.total?.normal).toEqual([
      view.damage[0].low + steal.low,
      view.damage[0].high + steal.high,
    ])
    expect(view.total?.heal?.normal).toEqual(steal.heal)
  })

  it('caps the critical chance at 100 and only shows a transform on weapons with a neutral line', () => {
    const transform = { element: 'water' as const, ratio: 68 as const }
    const neutral = weaponView({ weapon: VAMPIRE, stats: stats({ critChance: 95 }), transform, mastery: { active: false, normal: 0, crit: 0 } })
    expect(neutral.crit).toBe(100)
    expect(neutral.transform).toEqual(transform)
    const fireOnly = { ...VAMPIRE, effects: [VAMPIRE.effects[1]] } as AppItem
    expect(weaponView({ weapon: fireOnly, stats: null, transform, mastery: { active: false, normal: 0, crit: 0 } }).transform).toBeNull()
  })

  it('lists the AP and MP a hit takes and its base heals', () => {
    const equipment = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/en/equipment.json'), 'utf8')) as AppItem[]
    const effectsOf = (id: number) => weaponView({ weapon: equipment.find(it => it.ankama_id === id)!, stats: stats({ intelligence: 500 }), transform: null, mastery: { active: false, normal: 0, crit: 0 } }).effects
    expect(effectsOf(7172)).toEqual([{ stat: 'Fire heals', range: [1, 100] }]) // Boogey Wand
    expect(effectsOf(15216)).toEqual(Array(2).fill({ stat: 'Neutral heals', range: [26, 30] })) // Brutatax Wand
    expect(effectsOf(233)).toEqual([{ stat: 'AP Reduction', range: [1, 1] }]) // Kaiser
    expect(effectsOf(7110)).toContainEqual({ stat: 'AP Reduction', range: [1, 2] }) // Larval Wand
    expect(effectsOf(30855)).toEqual([{ stat: 'Steals MP', range: [1, 1] }]) // Captain Chafer's Daggers
    expect(effectsOf(24028)).toEqual([{ stat: 'MP Reduction', range: [1, 1] }]) // Phonemenal Scythe
  })

  it('hits with bare hands for 3 AP: 6–7, or 9–10 on a critical', () => {
    const fist = weaponView({ weapon: FIST, stats: stats(), transform: null, mastery: { active: false, normal: 0, crit: 0 } })
    expect([fist.ap, fist.crit, fist.damage[0].elem]).toEqual([3, 5, 'neutral'])
    expect([fist.damage[0].low, fist.damage[0].high, fist.damage[0].critLow, fist.damage[0].critHigh]).toEqual([6, 7, 9, 10])
  })

  it('adds weapon mastery as power, with its own value on critical hits', () => {
    const view = weaponView({ weapon: VAMPIRE, stats: stats(), transform: null, mastery: { active: true, normal: 300, crit: 360 } })
    expect(view.normalMods.power).toBe(300)
    expect(view.critMods.power).toBe(360)
  })
})

describe('spellView', () => {
  const spellsOf = (id: string) => (JSON.parse(readFileSync(resolve(process.cwd(), `public/data/en/spells/${id}.json`), 'utf8')) as ClassSpells).spells
  const cra = { spells: spellsOf('cra') }
  const viewOf = (classId: string, id: number, over: Partial<StatBlock> = {}) => {
    const spell = spellsOf(classId).find(s => s.id === id)!
    return spellView({ spell, grade: spell.levels.at(-1)!.grade, stats: stats(over), itemEffects: [], characterLevel: 200 })
  }
  const hitsOf = (group: SpellGroup) => group.entries.flatMap(e => (e.kind === 'hit' ? [e] : []))

  it("answers each line with its own critical, state by state (Cerberus)", () => {
    const { groups } = viewOf('ouginak', 13758)
    expect(groups.map(g => [g.condition?.kind === 'state' ? g.condition.label : null, ...hitsOf(g).map(h => [h.effect.min, h.crit?.min])])).toEqual([
      [null, [15, 19]], ['Rage', [21, 26]], ['Raage', [15, 19]], ['Animal Form', [13, 15]],
    ])
  })

  it('never pairs a line with a critical of another element or a lower one (Rekop)', () => {
    const hits = viewOf('ecaflip', 12853).groups.flatMap(hitsOf)
    expect(hits.length).toBeGreaterThan(20)
    for (const { effect, crit } of hits) {
      expect(crit!.element).toBe(effect.element)
      expect(crit!.hits).toBe(effect.hits)
    }
    // Two hands deal 8 of each element, with a critical of 12 for one and 10 for the other.
    expect(hits.filter(h => h.effect.element === 'air' && h.effect.min === 8 && !h.effect.display).map(h => h.crit!.min)).toEqual([12, 10])
  })

  it('caps the critical chance at 100 (Misfortune)', () => {
    expect(viewOf('ecaflip', 12880, { critChance: 95 }).crit).toBe(100)
  })

  it('sets apart what a sub-spell or a later trigger deals, outside the total (Misfortune)', () => {
    const [base] = viewOf('ecaflip', 12880).groups
    expect(base.total).toBeNull()
    expect(base.entries.map(e => (e.kind === 'hit' ? e.effect.min : e.kind === 'section' ? e.section : e.kind))).toEqual([41, 'indirect', 31])
  })

  it('gives no total to a hit that either steals or damages (Lazybeam, Affliction, Boomerang Arrow)', () => {
    for (const [cls, id] of [['eliotrope', 14606], ['eliotrope', 14584], ['cra', 32432]] as const) {
      expect(viewOf(cls, id).groups[0].total, String(id)).toBeNull()
    }
  })

  it('counts a repeated hit as many times as it lands (Cataract, two hits)', () => {
    const [base] = viewOf('huppermage', 13711, { chance: 100 }).groups
    expect(hitsOf(base).map(h => [h.effect.calcMin, h.effect.calcMax, h.effect.hits])).toEqual([[28, 32, 2]])
    expect(base.total).toEqual({ normal: [56, 64], crit: [68, 76], heal: null })
  })

  it("hits in the caster's best element, not always with Strength (Intimidation, Vajra)", () => {
    const [intimidation] = hitsOf(viewOf('iop', 13108, { intelligence: 1000 }).groups[0])
    expect([intimidation.effect.element, intimidation.effect.calcMin, intimidation.effect.calcMax]).toEqual(['fire', 88, 110])
    const [vajra] = hitsOf(viewOf('forgelance', 23829, { chance: 1000 }).groups[0])
    expect([vajra.effect.element, vajra.effect.calcMin, vajra.heal![0]]).toEqual(['water', 429, 214])
  })

  it('adds the best and the worst element of Supernova, which land together', () => {
    const [base] = viewOf('huppermage', 32033, { intelligence: 100 }).groups
    expect(hitsOf(base).map(h => [h.effect.element, h.effect.calcMin])).toEqual([['fire', 38], ['air', 9]])
    expect(base.total!.normal[0]).toBe(47)
  })

  it('shows every charge the game allows and no more', () => {
    const charges = (cls: string, id: number) => viewOf(cls, id).groups[0].charges.map(c => c.label)
    expect(charges('cra', 32435)).toEqual([1, 2]) // Frozen Arrow lasts 3 turns, stacks twice
    expect(charges('pandawa', 12815)).toEqual([1, 2, 3, 4]) // Distillation
    expect(charges('sram', 12933)).toEqual([1, 2, 3, 4, 5]) // Toxines
    expect(charges('iop', 13138)).toEqual([1, 2, 3]) // Accumulation states no limit
  })

  it('gives no collision total to a spell whose hits are alternatives (Alcoholic Breath)', () => {
    for (const id of [12784, 12794]) {
      const [base] = viewOf('pandawa', id).groups
      expect(base.entries.some(e => e.kind === 'push')).toBe(true)
      expect(base.pushTotal, String(id)).toBeNull()
    }
  })

  it('never adds poison ticks or delayed hits into a spell total', () => {
    for (const spell of cra.spells) {
      const view = spellView({ spell, grade: 6, stats: stats({ strength: 500 }), itemEffects: [], characterLevel: 200 })
      for (const group of view.groups) {
        if (!group.total) continue
        const instant = group.entries.flatMap(e => (e.kind === 'hit' && e.effect.kind !== 'poison' && !e.effect.delayed ? [e.effect] : []))
        expect(group.total.normal[0]).toBe(instant.reduce((s, e) => s + e.calcMin, 0))
      }
    }
  })

  it('shows Persecuting Arrow’s delayed hit apart, outside the total', () => {
    const spell = cra.spells.find(s => s.id === 32433)!
    const view = spellView({ spell, grade: 6, stats: stats({ agility: 500 }), itemEffects: [], characterLevel: 200 })
    const base = view.groups[0]
    expect(base.total).toBeNull()
    const at = base.entries.findIndex(e => e.kind === 'section' && e.section === 'delayed')
    expect(at).toBeGreaterThan(0)
    expect(base.entries.slice(at + 1).some(e => e.kind === 'hit' && e.effect.delayed === 1)).toBe(true)
    expect(base.entries.slice(0, at).every(e => e.kind !== 'hit' || !e.effect.delayed)).toBe(true)
  })

  it('counts a spell also castable on oneself (Sword of Iop, 0–8) as ranged, not melee', () => {
    const { spells } = JSON.parse(readFileSync(resolve(process.cwd(), 'public/data/en/spells/iop.json'), 'utf8')) as ClassSpells
    const spell = spells.find(s => s.id === 13125)!
    const hit = (over: Partial<StatBlock>) => {
      const entry = spellView({ spell, grade: 3, stats: stats({ strength: 1000, ...over }), itemEffects: [], characterLevel: 200 }).groups[0].entries.find(e => e.kind === 'hit')!
      return entry.kind === 'hit' ? entry.effect.calcMax : 0
    }
    expect(hit({ rangedDamagePercent: 50 })).toBe(Math.floor(hit({}) * 1.5))
    expect(hit({ meleeDamagePercent: 50 })).toBe(hit({}))
  })

  it('extends the range of modifiable spells with the build range', () => {
    const spell = cra.spells.find(s => {
      const level = s.levels.at(-1)
      return level && level.maxRange > 1 && level.rangeModifiable !== false
    })!
    const grade = spell.levels.at(-1)!.grade
    const base = spellView({ spell, grade, stats: stats(), itemEffects: [], characterLevel: 200 })
    const ranged = spellView({ spell, grade, stats: stats({ range: 3 }), itemEffects: [], characterLevel: 200 })
    if (base.range.melee || ranged.range.melee) throw new Error('expected a ranged spell')
    expect(ranged.range.max).toBe(base.range.max + 3)
  })
})

describe('spellBuffIcon', () => {
  it('reads buff lines in the four languages', () => {
    expect(spellBuffIcon('+2 AP')).toBe('ap')
    expect(spellBuffIcon('-1 PM')).toBe('mp_reduction')
    expect(spellBuffIcon('+50 Fuerza')).toBe('strength')
    expect(spellBuffIcon('+10% dommages finaux')).toBe('damage')
    expect(spellBuffIcon('Bouclier: 20% du niveau')).toBeNull()
  })
})
