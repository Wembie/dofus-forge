import { describe, expect, it } from 'vitest'
import type { AppItem, AppEffect } from '../../data/loaders.ts'
import { combinedEffects, dracoruneIssue, dracoruneSources, dracoruneTouches, transformDracorune, validDracorune, type Dracorune } from '../dracorunes.ts'
import { dracoruneOptions, quickRune, ALL_DRACORUNE_KINDS } from '../../features/optimizer/dracoCatalog.ts'
import { itemStatEffects } from '../stats.ts'
import { TRANSCENDENCE } from '../../features/equipment/transcendence.ts'

const effect = (stat: string, min: number, max = min): AppEffect => ({ stat, min, max })
const item = (effects: AppEffect[], extra: Partial<AppItem> = {}): AppItem => ({ ankama_id: 1, name: 'Fixture', slot: 'hat', level: 200, type: 'Hat', effects, set_id: null, image_url: null, ...extra })

describe('Dracorunas (pure engine functions)', () => {
  it('converts characteristics and damage after ordinary and transcendence smithmagic', () => {
    const piece = item([effect('Strength', 60, 80), effect('Earth Damage', 10), effect('Vitality', 300)])
    const result = transformDracorune(piece, { Strength: 10, 'exo:Strength': 20 }, { kind: 'element', from: 'earth', to: 'air' })!
    expect(result).toContainEqual(effect('Agility', 90, 110))
    expect(result).toContainEqual(effect('Air Damage', 10))
    expect(result).toContainEqual(effect('Vitality', 300))
    expect(piece.effects[0]).toEqual(effect('Strength', 60, 80))
  })
  it('rejects missing source, existing target, same element and non-forgeable items', () => {
    const selection = { kind: 'element', from: 'earth', to: 'air' } as const
    expect(transformDracorune(item([effect('Vitality', 200)]), {}, selection)).toBeNull()
    expect(transformDracorune(item([effect('Strength', 80), effect('Air Damage', -10)]), {}, selection)).toBeNull()
    expect(transformDracorune(item([effect('Strength', 80)]), { Agility: 1 }, selection)).toBeNull()
    expect(transformDracorune(item([effect('Strength', 80)]), {}, { ...selection, to: 'earth' })).toBeNull()
    expect(transformDracorune(item([effect('Strength', 80)], { slot: 'dofus' }), {}, selection)).toBeNull()
  })
  it('moves fixed and percentage resistance together, including penalties', () => {
    const piece = item([effect('Earth Resistance', -10), effect('% Earth Resistance', 8), effect('Critical Resistance', 20)])
    const result = transformDracorune(piece, {}, { kind: 'ivory', from: 'earth', to: 'water' })!
    expect(result).toEqual([effect('Water Resistance', -10), effect('% Water Resistance', 8), effect('Critical Resistance', 20)])
  })
  it('never converts Neutral: the game refuses it for damage and resistance alike', () => {
    expect(validDracorune({ kind: 'ivory', from: 'earth', to: 'neutral' })).toBe(false)
    expect(validDracorune({ kind: 'ivory', from: 'neutral', to: 'fire' })).toBe(false)
    expect(validDracorune({ kind: 'element', from: 'neutral', to: 'fire' })).toBe(false)
    expect(validDracorune({ kind: 'ivory', from: 'earth', to: 'fire' })).toBe(true)
  })
  it('preserves weapon attacks and removes outdated stat metadata', () => {
    const piece = item([{ ...effect('Earth damage', 10, 20), effect_id: 194 }, { ...effect('Strength', 80), effect_id: 11 }], { slot: 'weapon' })
    const result = transformDracorune(piece, {}, { kind: 'element', from: 'earth', to: 'fire' })!
    expect(result[0]).toEqual(piece.effects[0])
    expect(result[1]).toEqual(effect('Intelligence', 80))
  })
  it('makes the provisional Ebony rounding and neutral/penalty behavior explicit', () => {
    const piece = item([effect('Strength', 81), effect('Chance', 50), effect('Agility', -10), effect('Earth Damage', 13), effect('Air Damage', 9), effect('Neutral Damage', 12), effect('Power', 20)])
    const result = transformDracorune(piece, {}, { kind: 'ebony' })!
    expect(result).toContainEqual(effect('Power', 76))
    expect(result).toContainEqual(effect('Damage', 9))
    expect(result).toContainEqual(effect('Agility', -10))
    expect(result).toContainEqual(effect('Neutral Damage', 12))
    expect(result.some(e => e.stat === 'Chance')).toBe(false)
  })
  it('handles a fixed line whose API maximum is zero', () => {
    expect(combinedEffects(item([effect('Strength', 80, 0)]), { Strength: 10 })).toEqual([effect('Strength', 90, 90)])
  })
  it('rejects an explicit game restriction even when there is a convertible line', () => {
    const piece = item([effect('Strength', 80), effect('[!] Dracorune impossible', 0)])
    for (const rune of [{ kind: 'element', from: 'earth', to: 'air' }, { kind: 'ivory', from: 'earth', to: 'air' }, { kind: 'ebony' }] as const) {
      expect(dracoruneIssue(piece, {}, rune)).toBe('forbidden')
      expect(transformDracorune(piece, {}, rune)).toBeNull()
    }
  })
  it.each(['Dracorune not possible', 'Dracorruna imposible', 'Dracorune impossible', 'Dracorruna impossível'])(
    'reads the game veto from effect 539 with the label %s',
    stat => {
      const piece = item([effect('Water Damage', 16, 20), { ...effect(stat, 0), effect_id: 539 }], { slot: 'ring' })
      const rune = { kind: 'element', from: 'water', to: 'air' } as const
      expect(dracoruneIssue(piece, { MP: 1 }, rune)).toBe('forbidden')
      expect(transformDracorune(piece, { MP: 1 }, rune)).toBeNull()
    },
  )
  it('distinguishes a native destination from the unverified exo-only case', () => {
    const rune = { kind: 'element', from: 'earth', to: 'air' } as const
    expect(dracoruneIssue(item([effect('Strength', 80), effect('Agility', -10)]), {}, rune)).toBe('target')
    expect(dracoruneIssue(item([effect('Strength', 80)]), { Agility: 10 }, rune)).toBe('target_rune')
    expect(dracoruneIssue(item([effect('Strength', 80)]), {}, { ...rune, to: 'earth' })).toBe('same')
  })
  it('converts a passive lowercase-cased elemental damage line the same as its uppercase sibling', () => {
    // Real catalog data mixes casing for the same stat (e.g. Ilyzaelle Helmet
    // ships 'Air damage', lowercase d) — the conversion must not miss it.
    const piece = item([effect('Agility', 85), effect('Air damage', 11, 15), effect('Water Damage', 11, 15)])
    const result = transformDracorune(piece, {}, { kind: 'element', from: 'air', to: 'earth' })!
    expect(result).toContainEqual(effect('Strength', 85))
    expect(result).toContainEqual(effect('Earth damage', 11, 15))
    expect(result).toContainEqual(effect('Water Damage', 11, 15))
    expect(result.some(e => e.stat === 'Agility' || e.stat === 'Air damage')).toBe(false)
  })
  it('pools a lowercase-cased elemental damage line into Ebony the same as its uppercase sibling', () => {
    const piece = item([effect('Agility', 71, 100), effect('Chance', 71, 100), effect('Air damage', 11, 15), effect('Water Damage', 11, 15)])
    const result = transformDracorune(piece, {}, { kind: 'ebony' })!
    expect(result).toContainEqual(effect('Power', 70))
    expect(result).toContainEqual(effect('Damage', 10))
    expect(result.some(e => e.stat === 'Agility' || e.stat === 'Chance' || e.stat === 'Air damage' || e.stat === 'Water Damage')).toBe(false)
  })
  it('matches the exact examples supplied in the official devblog', () => {
    expect(transformDracorune(item([effect('Strength', 100), effect('Chance', 50), effect('Earth Damage', 10), effect('Water Damage', 5)]), {}, { kind: 'ebony' })).toEqual([effect('Power', 70), effect('Damage', 7)])
    expect(transformDracorune(item([effect('Strength', 100), effect('Chance', 100), effect('Agility', -100)]), {}, { kind: 'ebony' })).toEqual([effect('Agility', -100), effect('Power', 70)])
    // 90 * 0.7 is 62.999… in floating point, but 70% of 90 is exactly 63.
    for (const n of [90, 170, 180, 330, 340, 350, 360]) expect(transformDracorune(item([effect('Strength', n)]), {}, { kind: 'ebony' })).toEqual([effect('Power', n / 10 * 7)])
  })
})

describe('dracoruneTouches', () => {
  it('names the stat itself, its converted stat, or the Power and Damage an Ebony makes', () => {
    expect(dracoruneTouches('Strength', { kind: 'element', from: 'earth', to: 'air' })).toEqual(['Strength', 'Agility'])
    expect(dracoruneTouches('Earth damage', { kind: 'element', from: 'earth', to: 'fire' })).toEqual(['Earth damage', 'Fire damage'])
    expect(dracoruneTouches('% Water Resistance', { kind: 'ivory', from: 'water', to: 'neutral' })).toEqual(['% Water Resistance', '% Neutral Resistance'])
    expect(dracoruneTouches('Vitality', { kind: 'element', from: 'earth', to: 'air' })).toEqual(['Vitality'])
    expect(dracoruneTouches('Chance', { kind: 'ebony' })).toEqual(['Chance', 'Power', 'Damage'])
  })

  // The Forge skips a transcendence rune whose touched stats the order does
  // not read, without converting: that is only exact if the rune never moves
  // any other stat. Check it on every conversion and every rune.
  it('covers every stat a transcendence rune changes under any conversion', () => {
    const sum = (rows: AppEffect[]) => {
      const out = new Map<string, number>()
      for (const e of rows) out.set(e.stat, (out.get(e.stat) ?? 0) + e.min + e.max)
      return out
    }
    const pieces = [
      item([effect('Strength', 60, 80), effect('Earth Damage', 10), effect('% Fire Resistance', 5), effect('Fire Resistance', -10), effect('Vitality', 300)]),
      item([effect('Agility', 40), effect('Air damage', 8), effect('Chance', 30), effect('Water Damage', 6), effect('% Neutral Resistance', 7), effect('Power', 15)], { slot: 'ring' }),
      item([{ ...effect('Earth damage', 10, 20), effect_id: 194 }, effect('Intelligence', 50), effect('Fire Damage', 9), effect('Damage', 4)], { slot: 'weapon' }),
    ]
    let checked = 0
    for (const piece of pieces) {
      for (const rune of dracoruneOptions(ALL_DRACORUNE_KINDS) as Dracorune[]) {
        const before = transformDracorune(piece, {}, rune)
        if (!before) continue
        for (const row of TRANSCENDENCE) {
          const after = transformDracorune(piece, { [`exo:${row.stat}`]: row.ranks[2] }, rune)
          if (!after) continue
          const a = sum(before), b = sum(after), touched = dracoruneTouches(row.stat, rune)
          for (const stat of new Set([...a.keys(), ...b.keys()])) {
            if ((a.get(stat) ?? 0) !== (b.get(stat) ?? 0)) expect(touched, `${row.stat} under ${JSON.stringify(rune)} moved ${stat}`).toContain(stat)
          }
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(500)
  })

  // The Forge works out most runes on a converted item from the one line
  // they raise. Whenever it answers, it must match converting the item again
  // with the rune, on every conversion, rune, rank and kind of line.
  it('works out a rune on a converted item exactly as the full conversion', () => {
    const best = (e: AppEffect) => e.max !== 0 && e.max > e.min ? e.max : e.min
    const sums = (piece: AppItem, rows: AppEffect[]) => {
      const out = new Map<string, number>()
      for (const e of itemStatEffects({ ...piece, effects: rows })) out.set(e.stat, (out.get(e.stat) ?? 0) + best(e))
      return out
    }
    const pieces = [
      item([effect('Strength', 60, 80), effect('Earth Damage', 10), effect('% Fire Resistance', 5), effect('Fire Resistance', -10), effect('Vitality', 300)]),
      item([effect('Agility', 40), effect('Air damage', 8), effect('Chance', 30), effect('Water Damage', 6), effect('% Neutral Resistance', 7), effect('Power', 15)], { slot: 'ring' }),
      item([effect('Intelligence', -20, 0), effect('Intelligence', 30), effect('Agility', 0), effect('Wisdom', -5, 0), effect('Fire Damage', 0, 3)], { slot: 'amulet' }),
      item([{ ...effect('Earth damage', 10, 20), effect_id: 194 }, effect('Air damage', 5, 9), effect('Intelligence', 50), effect('Fire Damage', 9), effect('Damage', 4), effect('Agility', -15)], { slot: 'weapon' }),
    ]
    let answered = 0
    for (const piece of pieces) {
      for (const rune of dracoruneOptions(ALL_DRACORUNE_KINDS) as Dracorune[]) {
        const effects = transformDracorune(piece, {}, rune)
        if (!dracoruneSources(rune).some(stat => piece.effects.some(e => e.stat === stat))) expect(effects).toBeNull()
        if (!effects) continue
        const before = sums(piece, effects)
        for (const row of TRANSCENDENCE) {
          for (const value of [...row.ranks, 1, 37]) {
            for (const key of [`exo:${row.stat}`, row.stat]) {
              const quick = quickRune(piece, effects, row.stat, value, rune)
              if (quick === undefined) continue
              const after = transformDracorune(piece, { [key]: value }, rune)
              const b = after ? sums(piece, after) : null
              const delta = b ? [...new Set([...before.keys(), ...b.keys()])].flatMap(stat => {
                const change = (b.get(stat) ?? 0) - (before.get(stat) ?? 0)
                return change ? [{ stat, value: change }] : []
              }) : []
              expect(quick, `${row.stat} +${value} on ${piece.slot} under ${JSON.stringify(rune)}`).toEqual(delta.length ? delta[0] : null)
              expect(delta.length).toBeLessThanOrEqual(1)
              answered++
            }
          }
        }
      }
    }
    expect(answered).toBeGreaterThan(5000)
  })
})
