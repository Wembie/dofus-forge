import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { AppItem, AppSet } from '@/data/loaders.ts'

const item = (id: number) => ({ ankama_id: id, name: `item-${id}`, level: 1, type: 'Hat', slot: 'hat', set_id: null, image_url: null, effects: [] }) as unknown as AppItem
const set = (id: number) => ({ ankama_id: id, name: `set-${id}`, items: [], bonuses: {} }) as unknown as AppSet

beforeEach(() => { vi.resetModules() })

describe('catalog hand-off from the data store to the planner store', () => {
  it('keeps the planner store out of the data store, which every page loads', () => {
    expect(readFileSync('src/store/dataStore.ts', 'utf8')).not.toMatch(/from '\.\/buildStore/)
  })

  it('takes a catalog loaded before the planner store existed', async () => {
    const { useDataStore } = await import('../dataStore.ts')
    const equipment = [item(1)], sets = [set(2)]
    useDataStore.setState({ equipment, sets })
    const { useBuildStore } = await import('../buildStore.ts')
    expect(useBuildStore.getState()._equipment).toBe(equipment)
    expect(useBuildStore.getState()._sets).toBe(sets)
  })

  it('takes each catalog loaded afterwards, and ignores a load that is starting', async () => {
    const { useDataStore } = await import('../dataStore.ts')
    const { useBuildStore } = await import('../buildStore.ts')
    const equipment = [item(3)], sets = [set(4)]
    useDataStore.setState({ equipment, sets })
    expect(useBuildStore.getState()._equipment).toBe(equipment)
    expect(useBuildStore.getState()._sets).toBe(sets)
    useDataStore.setState({ equipment: null, sets: null })
    expect(useBuildStore.getState()._equipment).toBe(equipment)
  })
})
