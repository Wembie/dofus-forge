import { describe, expect, it } from 'vitest'
import type { AppItem } from '../../data/loaders.ts'
import { buildStats } from '../buildStats.ts'
import { countedRunes, exoticKey, forgeSlotRunes, sameExoSlot } from '../runes.ts'

describe('forgeSlotRunes', () => {
  it('gives a bare piece no runes', () => {
    expect(forgeSlotRunes(undefined, undefined)).toEqual({})
  })

  it.each([['ap', 'AP'], ['mp', 'MP'], ['range', 'Range'], ['summons', 'Summons']] as const)('turns a %s exo into one %s rune', (exo, stat) => {
    expect(forgeSlotRunes(exo, undefined)).toEqual({ [stat]: 1 })
  })

  it('stores a transcendence rune under the exotic key', () => {
    expect(forgeSlotRunes(undefined, { stat: 'Strength', value: 10 })).toEqual({ [exoticKey('Strength')]: 10 })
  })

  it('keeps a pro exo with the normal runes, next to the exo', () => {
    expect(forgeSlotRunes('mp', { stat: 'Vitality', value: 40, exotic: true })).toEqual({ MP: 1, Vitality: 40 })
  })
})

// Client 3.8.4.9: "It is not possible to accumulate bonuses obtained by
// smithmagic of higher than 1 AP, 1 MP and 1 Range".
describe('countedRunes', () => {
  const all = () => true

  it('counts one AP, one MP and one Range rune per character and leaves the rest alone', () => {
    const runes = { hat: { AP: 1, Strength: 10 }, cape: { AP: 1, Summons: 1 }, belt: { AP: 1, Summons: 1 }, ring1: { MP: 1 }, ring2: { MP: 1, Range: 1 }, boots: { Range: 1 } }
    expect(countedRunes(runes, all)).toEqual({ hat: { AP: 1, Strength: 10 }, cape: { Summons: 1 }, belt: { Summons: 1 }, ring1: { MP: 1 }, ring2: { Range: 1 }, boots: {} })
    expect(runes.cape.AP).toBe(1)
  })

  it('an exo left on an empty slot does not use up the one that counts', () => {
    expect(countedRunes({ hat: { AP: 1 }, cape: { AP: 1 } }, slot => slot !== 'hat')).toEqual({ cape: { AP: 1 } })
  })

  it('names the other worn piece that already has the exo', () => {
    const runes = { hat: { AP: 1 }, cape: { AP: 1, Vitality: 50 }, belt: { Vitality: 50 } }
    expect(sameExoSlot(runes, 'cape', 'AP', all)).toBe('hat')
    expect(sameExoSlot(runes, 'cape', 'AP', slot => slot !== 'hat')).toBeNull()
    expect(sameExoSlot(runes, 'cape', 'Vitality', all)).toBeNull()
    expect(sameExoSlot(runes, 'cape', 'MP', all)).toBeNull()
  })

  it('the planner sheet adds a single AP exo, on a converted piece too', () => {
    const piece = (ankama_id: number, slot: string) => ({ ankama_id, name: slot, slot, level: 200, type: slot, set_id: null, effects: [{ stat: 'Strength', min: 50, max: 0 }] }) as unknown as AppItem
    const zero = { vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0 }
    const none = { vitality: false, wisdom: false, strength: false, intelligence: false, chance: false, agility: false }
    const ap = (runes: Parameters<typeof buildStats>[7], draco: Parameters<typeof buildStats>[8] = {}) =>
      buildStats('iop', 200, zero, none, { hat: 1, cape: 2, belt: 3 }, [piece(1, 'hat'), piece(2, 'cape'), piece(3, 'belt')], [], runes, draco)!.ap
    const bare = ap({})
    expect(ap({ hat: { AP: 1 } })).toBe(bare + 1)
    expect(ap({ hat: { AP: 1 }, cape: { AP: 1 }, belt: { AP: 1 } })).toBe(bare + 1)
    expect(ap({ hat: { AP: 1 }, cape: { AP: 1 } }, { cape: { itemId: 2, rune: { kind: 'ebony' } } })).toBe(bare + 1)
  })
})
