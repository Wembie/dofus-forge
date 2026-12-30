import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { AppSpell, AppSpellEffect, AppSpellLevel } from '@/data/spellLoaders.ts'
import { GAME_CLASSES } from '@/data/classes.generated.ts'
import type { ClassGuideData } from './data.ts'
import { damagePerAp, elementsByLevel, gradeAt, gradeDamage, spellPairs, summarize } from './analysis.ts'

const hit = (element: AppSpellEffect['element'], min: number, max: number, extra: Partial<AppSpellEffect> = {}): AppSpellEffect =>
  ({ element, min, max, kind: 'damage', ...extra })
const level = (effects: AppSpellEffect[], grade = 1, ap = 3): AppSpellLevel =>
  ({ grade, ap, minRange: 1, maxRange: 5, maxPerTurn: 2, critChance: 0, effects })
const spell = (id: number, levels: AppSpellLevel[], element: AppSpell['element'] = 'earth'): AppSpell =>
  ({ id, name: `Spell ${id}`, element, is_variant: false, image_url: null, levels })

describe('gradeDamage', () => {
  it('counts an area hit once, not once per cell', () => {
    expect(gradeDamage(level([hit('water', 24, 28), hit('water', 24, 28), hit('water', 24, 28)]))).toEqual({ water: 26 })
  })

  it('adds simultaneous hits of different elements', () => {
    expect(gradeDamage(level([hit('earth', 10, 12), hit('fire', 20, 22)]))).toEqual({ earth: 11, fire: 21 })
  })

  it('counts a repeated hit as many times as it lands', () => {
    expect(gradeDamage(level([hit('water', 14, 16, { hits: 2 })]))).toEqual({ water: 30 })
  })

  it('counts once a hit that either steals or damages', () => {
    expect(gradeDamage(level([hit('fire', 23, 26), hit('fire', 23, 26, { kind: 'steal' })]))).toEqual({ fire: 25 })
  })

  it('keeps the first of mutually exclusive tiers', () => {
    expect(gradeDamage(level([hit('fire', 7, 7), hit('fire', 10, 10), hit('fire', 13, 13)]))).toEqual({ fire: 7 })
  })

  it('pays out only the discharge of a charge/discharge spell', () => {
    const effects = [
      { ...hit('fire', 11, 13), kind: 'steal' as const }, { ...hit('fire', 23, 27), kind: 'steal' as const },
      hit('fire', 34, 38), hit('fire', 52, 56),
    ]
    expect(gradeDamage(level(effects))).toEqual({ fire: 36 })
  })

  it('leaves out delayed hits, tooltip-only lines, poison and fixed values', () => {
    const effects = [
      hit('air', 20, 22), hit('air', 40, 44, { delayed: 2 }), hit('air', 90, 99, { display: true }),
      { ...hit('air', 5, 6), kind: 'poison' as const }, hit('neutral', 50, 0),
    ]
    expect(gradeDamage(level(effects))).toEqual({ air: 21 })
  })

  it('uses the best conditional branch only when nothing hits unconditionally', () => {
    expect(gradeDamage(level([hit('earth', 30, 30, { condition: { kind: 'shield' } })]))).toEqual({ earth: 30 })
    expect(gradeDamage(level([hit('earth', 10, 10), hit('earth', 30, 30, { condition: { kind: 'shield' } })]))).toEqual({ earth: 10 })
  })
})

describe('damagePerAp', () => {
  it('counts the best element of a random-element spell, the sum otherwise', () => {
    const lvl = level([hit('earth', 20, 20), hit('fire', 20, 20)], 1, 2)
    expect(damagePerAp(spell(1, [lvl], 'mixed'), lvl)).toBe(10)
    expect(damagePerAp(spell(1, [lvl], 'earth'), lvl)).toBe(20)
  })
})

describe('gradeAt', () => {
  const sp = spell(1, [level([hit('earth', 10, 10)], 1), level([hit('earth', 20, 20)], 2), level([hit('earth', 30, 30)], 3)])
  it('gives the highest grade unlocked at that level, or null before the first', () => {
    expect(gradeAt(sp, [5, 70, 140], 1)).toBeNull()
    expect(gradeAt(sp, [5, 70, 140], 69)?.grade).toBe(1)
    expect(gradeAt(sp, [5, 70, 140], 200)?.grade).toBe(3)
  })
})

describe('elementsByLevel', () => {
  it('names one leader, or every element in a tie', () => {
    const spells = [
      spell(1, [level([hit('earth', 30, 30)])]),
      spell(2, [level([hit('earth', 30, 30)])]),
      spell(3, [level([hit('fire', 30, 30)])]),
      spell(4, [level([hit('fire', 29, 29)])]),
    ]
    const [early, late] = elementsByLevel(spells, { 1: [1], 2: [1], 3: [1], 4: [100] }, [20, 200])
    expect(early.leaders).toEqual(['earth'])
    expect(late.leaders).toEqual(['earth', 'fire'])
  })
})

describe('class guide data', () => {
  const ROOT = join(__dirname, '..', '..', '..')
  const read = (lang: string) => JSON.parse(readFileSync(join(ROOT, 'public', 'data', lang, 'class-guide.json'), 'utf8')) as ClassGuideData

  it('has every class, its eight roles and texts in all four languages', () => {
    for (const lang of ['en', 'es', 'fr', 'pt']) {
      const data = read(lang)
      expect(data.roles.map(r => r.id), lang).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
      for (const cls of GAME_CLASSES) {
        const c = data.classes[cls.id]
        expect(c, `${lang} ${cls.id}`).toBeDefined()
        expect(c.title && c.gameplay, `${lang} ${cls.id}`).toBeTruthy()
        expect(c.complexity).toBeGreaterThanOrEqual(1)
        expect(c.complexity).toBeLessThanOrEqual(5)
        expect(c.roles).toHaveLength(8)
        expect(c.gameplay).not.toMatch(/<(?!\/?b>)/)
      }
    }
  })

  it('pairs every class spell with its variant and knows when each grade unlocks', () => {
    const data = read('en')
    for (const cls of GAME_CLASSES) {
      const spells = (JSON.parse(readFileSync(join(ROOT, 'public', 'data', 'en', 'spells', `${cls.id}.json`), 'utf8')) as { spells: AppSpell[] }).spells
      const c = data.classes[cls.id]
      const pairs = spellPairs(spells, c.pairs, c.unlock)
      expect(pairs.length, cls.id).toBeGreaterThan(0)
      for (const [base, variant] of pairs) {
        expect(base.unlock, `${cls.id} ${base.name}`).not.toBeNull()
        expect(variant.unlock, `${cls.id} ${variant.name}`).not.toBeNull()
      }
      // No spell's single cast reads as an outlier any more (the old sum of every line did).
      for (const sp of spells) expect(summarize(sp, c.unlock[sp.id]).perAp, `${cls.id} ${sp.name}`).toBeLessThan(60)
    }
  })
})
