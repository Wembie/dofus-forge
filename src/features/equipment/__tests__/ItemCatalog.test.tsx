// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, within, waitFor } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { SLOT_CONFIGS } from '../slotConfig.ts'
import { ItemCatalog } from '../ItemCatalog.tsx'
import { STORAGE_KEY } from '@/features/optimizer/forgeConfig.ts'

let observerCallback: IntersectionObserverCallback | null = null
class FakeObserver {
  constructor(cb: IntersectionObserverCallback) { observerCallback = cb }
  observe() {}
  disconnect() {}
  unobserve() {}
  takeRecords() { return [] }
}

const HAT = SLOT_CONFIGS.find(s => s.id === 'hat')!
const items: AppItem[] = Array.from({ length: 50 }, (_, i) => ({
  ankama_id: i + 1, name: `Item ${i + 1}`, slot: 'hat', type: 'Hat', level: 100,
  effects: [], set_id: i === 0 ? 900 : null,
}) as unknown as AppItem)
const SET = { ankama_id: 900, name: 'Test Set', items: [1], bonuses: {} } as unknown as AppSet

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', FakeObserver)
  useDataStore.setState({ equipment: items, sets: [SET] })
  useBuildStore.setState({ equipped: {} })
  localStorage.removeItem(STORAGE_KEY)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const cardCount = () => screen.queryAllByText(/^Item \d+$/).length

// Renders every portrait/item card in jsdom: about 1-2 s alone, but over 40 s
// when the whole suite runs in parallel on a loaded machine (seen with the repo
// folder syncing), past the global 20 s limit.
vi.setConfig({ testTimeout: 60_000 })

describe('ItemCatalog', () => {
  it('Escape closes only the set modal both while loading and after it opens', async () => {
    const onClose = vi.fn()
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={onClose} />)
    // The card's set link (the set filter lists the same name as an <option>).
    fireEvent.click(screen.getByRole('button', { name: /Test Set/ }))
    expect(screen.getAllByText('Test Set').length).toBeGreaterThan(1)
    expect(screen.getAllByRole('dialog')).toHaveLength(1)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    onClose.mockClear()
    act(() => { useDataStore.setState({ sets: [{ ...SET, items: [1, 2], bonuses: { 2: [] } }] }) })
    fireEvent.click(screen.getByRole('button', { name: /Test Set/ }))
    // The set modal is lazy-loaded; its first import can outlast waitFor's 1 s default under load.
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(2), { timeout: 15_000 })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getAllByRole('dialog')).toHaveLength(1), { timeout: 15_000 })
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('a pending infinite-scroll bump does not grow the list after a filter change', () => {
    vi.useFakeTimers()
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)
    expect(cardCount()).toBe(20)

    act(() => {
      observerCallback!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    })
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'item' } })
    act(() => { vi.advanceTimersByTime(200) })
    expect(cardCount()).toBe(20)
  })

  it('starring a card keeps the loaded pages', () => {
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)
    act(() => {
      observerCallback!([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
    })
    expect(cardCount()).toBe(40)
    fireEvent.click(within(screen.getByText('Item 30').closest('article')!).getByLabelText(/favorite/))
    expect(cardCount()).toBe(40)
  })

  it('updates the preview when another piece is equipped meanwhile', () => {
    const vit = (min: number) => [{ stat: 'Vitality', min, max: 0 }]
    const hat = { ankama_id: 1, name: 'Hat', slot: 'hat', type: 'Hat', level: 1, effects: vit(100), set_id: null } as unknown as AppItem
    const cape = { ...hat, ankama_id: 2, name: 'Cape', slot: 'cape', effects: vit(50) }
    useDataStore.setState({ equipment: [hat, cape], sets: [] })
    useBuildStore.getState().setEquipment([hat, cape])
    useBuildStore.getState().setClass('iop')
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)
    fireEvent.click(document.querySelector('.catalog-card-inspect')!)
    const hpChange = () => document.querySelector('.catalog-deltas .has-change em')!.textContent
    expect(hpChange()).toBe('+100')
    act(() => useBuildStore.getState().equipItem('cape', 2))
    expect(hpChange()).toBe('+100')
  })

  it('keeps the active type filter applied while searching by name', () => {
    const mixed: AppItem[] = [
      { ankama_id: 1, name: 'Dragopavo ebano', slot: 'hat', type: 'Dragopavo', level: 60, effects: [] },
      { ankama_id: 2, name: 'Mulagua ebano', slot: 'hat', type: 'Mulagua', level: 60, effects: [] },
    ] as unknown as AppItem[]
    useDataStore.setState({ equipment: mixed, sets: [] })
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)

    fireEvent.click(screen.getByRole('button', { name: 'Mulagua' }))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ebano' } })

    expect(screen.queryByText('Dragopavo ebano')).toBeNull()
    expect(screen.getByText('Mulagua ebano')).not.toBeNull()
  })

  it('right-clicking a card equips it and pins its slot for the Forge', () => {
    const onAfterEquip = vi.fn()
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} onAfterEquip={onAfterEquip} />)

    const card = screen.getByText('Item 1').closest('article')!
    fireEvent.contextMenu(card)

    expect(onAfterEquip).toHaveBeenCalledWith('hat')
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.lockedSlots).toContain('hat')
  })

  it('the pin button equips and pins without needing a right click', () => {
    const onAfterEquip = vi.fn()
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} onAfterEquip={onAfterEquip} />)

    const card = screen.getByText('Item 1').closest('article')!
    const { getByLabelText } = within(card)
    fireEvent.click(getByLabelText('catalog_card_pin'))

    expect(onAfterEquip).toHaveBeenCalledWith('hat')
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.lockedSlots).toContain('hat')
  })

  it('does not offer Game Master items', () => {
    const ring = (ankama_id: number, name: string) => ({ ankama_id, name, slot: 'ring', type: 'Ring', level: 1, effects: [], set_id: null }) as unknown as AppItem
    useDataStore.setState({ equipment: [ring(9031, 'Anillote del Maestro Jambo'), ring(5, 'Plain Ring')], sets: [] })
    render(<ItemCatalog slot={SLOT_CONFIGS.find(s => s.id === 'ring1')!} slotId="ring1" onClose={() => {}} />)
    expect(screen.getByText('Plain Ring')).toBeTruthy()
    expect(screen.queryByText('Anillote del Maestro Jambo')).toBeNull()
  })

  it('pins the first Dofus slot for a Prysmaradite picked from another one, and keeps the Dofus worn there', () => {
    const dofus = (ankama_id: number, name: string, type: string) => ({ ankama_id, name, slot: 'dofus', type, level: 1, effects: [], set_id: null }) as unknown as AppItem
    useDataStore.setState({ equipment: [dofus(1, 'Turquoise', 'Dofus'), dofus(2, 'Pryssure', 'Prysmaradite')], sets: [] })
    useBuildStore.setState({ equipped: { dofus3: 1 } })
    render(<ItemCatalog slot={SLOT_CONFIGS.find(s => s.id === 'dofus3')!} slotId="dofus3" onClose={() => {}} />)
    const card = screen.getByText('Pryssure').closest('article')!
    fireEvent.click(card.querySelector('.catalog-card-inspect')!)
    expect(document.querySelector('.catalog-replaces')!.textContent).toBe('catalog_fills_empty')
    fireEvent.click(within(card).getByLabelText('catalog_card_pin'))
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).lockedSlots).toEqual(['dofus1'])
  })

  it('returns to the list when equipping moves on to the next Dofus slot', () => {
    const dofus = { ankama_id: 1, name: 'Turquoise', slot: 'dofus', type: 'Dofus', level: 1, effects: [], set_id: null } as unknown as AppItem
    useDataStore.setState({ equipment: [dofus], sets: [] })
    const of = (id: 'dofus1' | 'dofus2') => <ItemCatalog slot={SLOT_CONFIGS.find(s => s.id === id)!} slotId={id} onClose={() => {}} onAfterEquip={() => rerender(of('dofus2'))} />
    const { rerender } = render(of('dofus1'))
    fireEvent.click(document.querySelector('.catalog-card-inspect')!)
    expect(document.querySelector('.has-selection')).toBeTruthy()
    fireEvent.click(document.querySelector('.catalog-equip .site-primary')!)
    expect(useBuildStore.getState().equipped.dofus1).toBe(1)
    expect(document.querySelector('.has-selection')).toBeNull()
  })

  it('goes back to the inspected card also when tapping Back did not focus the button (Safari)', async () => {
    render(<ItemCatalog slot={HAT} slotId="hat" onClose={() => {}} />)
    const card = document.querySelectorAll<HTMLElement>('.catalog-card-inspect')[5]
    fireEvent.click(card)
    act(() => (document.activeElement as HTMLElement | null)?.blur())
    fireEvent.click(document.querySelector('.catalog-back')!)
    await waitFor(() => expect(document.activeElement).toBe(card))
  })

  it('leaves out what no player can equip and keeps the quest items', () => {
    const ring = (ankama_id: number, name: string, restriction?: string) => ({ ankama_id, name, slot: 'ring', type: 'Ring', level: 100, effects: [], set_id: null, restriction }) as unknown as AppItem
    useDataStore.setState({ equipment: [ring(1, 'Sendar', 'unequippable'), ring(2, 'Quest Ring', 'temporary'), ring(3, 'Gelano')], sets: [] })
    render(<ItemCatalog slot={SLOT_CONFIGS.find(s => s.id === 'ring1')!} slotId="ring1" onClose={() => {}} />)
    expect(['Sendar', 'Quest Ring', 'Gelano'].map(name => !!screen.queryByText(name))).toEqual([false, true, true])
  })

  it('marks a set ring already worn in the other ring slot', () => {
    const ring = { ankama_id: 77, name: 'Set Ring', slot: 'ring', type: 'Ring', level: 100, effects: [], set_id: 900 } as unknown as AppItem
    useDataStore.setState({ equipment: [ring], sets: [{ ...SET, items: [77] }] })
    useBuildStore.setState({ equipped: { ring1: 77 } })
    render(<ItemCatalog slot={SLOT_CONFIGS.find(s => s.id === 'ring2')!} slotId="ring2" onClose={() => {}} />)
    expect(screen.getByText('Set Ring').closest('button')!.getAttribute('aria-disabled')).toBe('true')
  })
})
