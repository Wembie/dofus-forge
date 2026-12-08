import { describe, expect, it } from 'vitest'
import type { AppItem, AppEffect } from '../../data/loaders.ts'
import { combinedEffects, dracoruneIssue, transformDracorune } from '../dracorunes.ts'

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
    const result = transformDracorune(piece, {}, { kind: 'ivory', from: 'earth', to: 'neutral' })!
    expect(result).toEqual([effect('Neutral Resistance', -10), effect('% Neutral Resistance', 8), effect('Critical Resistance', 20)])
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
  })
})
