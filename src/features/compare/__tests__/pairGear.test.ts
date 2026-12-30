import { describe, expect, it } from 'vitest'
import { pairGear } from '../pairGear.ts'

const worn = (...args: Parameters<typeof pairGear>) => pairGear(...args).filter(p => p.a != null || p.z != null)

describe('pairGear', () => {
  it('pairs the same rings and Dofus placed in another order', () => {
    const pairs = worn({ hat: 9, ring1: 1, ring2: 2, dofus2: 5, dofus3: 6 }, { hat: 9, ring1: 2, ring2: 1, dofus1: 6, dofus4: 5 })
    expect(pairs).toHaveLength(5)
    expect(pairs.every(p => p.a === p.z)).toBe(true)
  })

  it('sets only what is left over side by side', () => {
    expect(worn({ dofus1: 5, dofus2: 6 }, { dofus1: 7, dofus2: 5 })).toEqual([{ slot: 'dofus1', a: 5, z: 5 }, { slot: 'dofus2', a: 6, z: 7 }])
  })

  it('keeps one row per slot when the reference wears more', () => {
    expect(worn({ dofus1: 5 }, { dofus1: 7, dofus2: 5 })).toEqual([{ slot: 'dofus1', a: 5, z: 5 }, { slot: 'dofus2', a: undefined, z: 7 }])
  })

  it('compares every other slot on its own', () => {
    expect(worn({ hat: 1 }, { cape: 1 })).toEqual([{ slot: 'hat', a: 1, z: undefined }, { slot: 'cape', a: undefined, z: 1 }])
  })
})
