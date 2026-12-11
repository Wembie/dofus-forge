import { describe, expect, it } from 'vitest'
import { exoticKey, forgeSlotRunes } from '../runes.ts'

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
