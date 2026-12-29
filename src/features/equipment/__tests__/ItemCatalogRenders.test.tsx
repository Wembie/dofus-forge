// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { SLOT_CONFIGS } from '../slotConfig.ts'

const renders = new Map<number, number>()
vi.mock('../ItemFacts.tsx', async importOriginal => {
  const real = await importOriginal<typeof import('../ItemFacts.tsx')>()
  // Not memoized, so it counts every render of the card around it.
  return { ...real, ItemFactsList: ({ item }: { item: AppItem }) => { renders.set(item.ankama_id, (renders.get(item.ankama_id) ?? 0) + 1); return null } }
})
const { ItemCatalog } = await import('../ItemCatalog.tsx')

class FakeObserver { observe() {} disconnect() {} unobserve() {} takeRecords() { return [] } }
const HAT = SLOT_CONFIGS.find(s => s.id === 'hat')!
const items = Array.from({ length: 20 }, (_, i) => ({
  ankama_id: i + 1, name: `Item ${i + 1}`, slot: 'hat', type: 'Hat', level: 100, effects: [], set_id: null,
}) as unknown as AppItem)

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  useDataStore.setState({ equipment: items, sets: [] })
  useBuildStore.setState({ equipped: {} })
  renders.clear()
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const inspectOf = (name: string) => screen.getByText(name, { selector: 'button' }).closest('article')!.querySelector<HTMLButtonElement>('.catalog-card-inspect')!

describe('ItemCatalog renders', () => {
  it('inspecting one card re-renders that card only, not the whole grid', () => {
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)
    expect(renders.size).toBe(20)
    const before = new Map(renders)

    renders.clear()
    fireEvent.click(inspectOf('Item 5'))
    expect([...renders.keys()]).toEqual([5])

    // Moving the selection repaints the card it leaves and the one it reaches.
    renders.clear()
    fireEvent.click(inspectOf('Item 9'))
    expect([...renders.keys()].sort((a, b) => a - b)).toEqual([5, 9])

    expect(before.get(1)).toBe(1)
  })
})
