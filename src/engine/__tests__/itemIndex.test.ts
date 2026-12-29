import { describe, expect, it } from 'vitest'
import type { AppItem } from '../../data/loaders.ts'
import { itemIndex } from '../itemIndex.ts'
import { buildStats } from '../buildStats.ts'
import { CHARACTERISTICS, type AllocatedCharacteristics, type ScrolledCharacteristics } from '../types.ts'

const ZERO_ALLOC = Object.fromEntries(CHARACTERISTICS.map(c => [c, 0])) as AllocatedCharacteristics
const NO_SCROLLS = Object.fromEntries(CHARACTERISTICS.map(c => [c, false])) as ScrolledCharacteristics

const item = (id: number, slot: string, vitality = 0): AppItem =>
  ({ ankama_id: id, name: `Item ${id}`, level: 1, type: 'Misc', slot, effects: vitality ? [{ stat: 'Vitality', min: vitality, max: vitality }] : [], set_id: null, image_url: null }) as AppItem

describe('itemIndex', () => {
  it('builds the id index once per catalog array and reuses it', () => {
    const catalog = [item(1, 'hat'), item(2, 'cape')]
    const index = itemIndex(catalog)
    expect(index.get(2)).toBe(catalog[1])
    expect(itemIndex(catalog)).toBe(index)
  })

  it('a reloaded catalog (a new array) gets its own index, never a stale one', () => {
    const first = [item(1, 'hat')]
    const reloaded = [item(1, 'hat', 50)]
    expect(itemIndex(reloaded)).not.toBe(itemIndex(first))
    expect(itemIndex(reloaded).get(1)).toBe(reloaded[0])
  })

  it('buildStats reads the catalog through the shared index', () => {
    const catalog = [item(1, 'hat', 100)]
    const stats = (equipment: AppItem[]) => buildStats('iop', 200, { ...ZERO_ALLOC }, { ...NO_SCROLLS }, { hat: 1 }, equipment, [], {}, {})
    const base = buildStats('iop', 200, { ...ZERO_ALLOC }, { ...NO_SCROLLS }, {}, catalog, [], {}, {})!.vitality
    expect(stats(catalog)!.vitality).toBe(base + 100)
    expect(stats(catalog)!.vitality).toBe(base + 100)
    expect(itemIndex(catalog).has(1)).toBe(true)
  })
})
