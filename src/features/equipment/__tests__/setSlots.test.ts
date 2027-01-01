import { describe, it, expect } from 'vitest'
import type { AppItem } from '@/data/loaders.ts'
import { assignSetSlots, slotForPiece } from '../setSlots.ts'

const item = (ankama_id: number, slot: string) => ({ ankama_id, slot, name: String(ankama_id) }) as AppItem

describe('assignSetSlots', () => {
  const A = item(1, 'ring'), B = item(2, 'ring'), HAT = item(3, 'hat')

  it('puts both rings of a set in different slots when both ring slots are full', () => {
    const out = assignSetSlots([A, B], { ring1: 90, ring2: 91 })
    expect(Object.fromEntries(out.map(o => [o.slot, o.item.ankama_id]))).toEqual({ ring1: 1, ring2: 2 })
  })

  it('prefers the empty ring slot, then the other one', () => {
    const out = assignSetSlots([A, B], { ring1: 90 })
    expect(out.map(o => [o.slot, o.item.ankama_id])).toEqual([['ring2', 1], ['ring1', 2]])
  })

  it('skips items that are already equipped', () => {
    const out = assignSetSlots([A, B, HAT], { ring1: 1, hat: 77 })
    expect(out.map(o => [o.slot, o.item.ankama_id])).toEqual([['ring2', 2], ['hat', 3]])
  })

  it('keeps a set ring that is already worn and replaces the other ring', () => {
    const out = assignSetSlots([A, B], { ring1: 1, ring2: 91 })
    expect(out.map(o => [o.slot, o.item.ankama_id])).toEqual([['ring2', 2]])
  })

  it('does not swap a worn piece for its alternative in the same slot', () => {
    const BOW = item(4, 'weapon'), WAND = item(5, 'weapon')
    expect(assignSetSlots([BOW, WAND, HAT], { weapon: 4 }).map(o => o.slot)).toEqual(['hat'])
  })
})

describe('slotForPiece', () => {
  const A = item(1, 'ring'), B = item(2, 'ring'), BOW = item(4, 'weapon'), WAND = item(5, 'weapon')

  it('prefers an empty slot, then one without a piece of the set', () => {
    expect(slotForPiece(B, [A, B], { ring1: 1 })).toBe('ring2')
    expect(slotForPiece(B, [A, B], { ring1: 1, ring2: 91 })).toBe('ring2')
    expect(slotForPiece(B, [A, B], { ring1: 90, ring2: 1 })).toBe('ring1')
  })

  it('still swaps an alternative piece when asked for that one', () => {
    expect(slotForPiece(WAND, [BOW, WAND], { weapon: 4 })).toBe('weapon')
  })
})
