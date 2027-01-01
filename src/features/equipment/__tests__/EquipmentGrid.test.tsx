// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { EquipmentGrid } from '../EquipmentGrid.tsx'
import { openSlot } from '../openSlot.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useForgePicks } from '@/features/optimizer/forgePicks.ts'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  useBuildStore.getState().reset()
  useDataStore.setState({ equipment: null, loading: false })
  useForgePicks.setState({ required: [], banned: [] })
  vi.unstubAllGlobals()
})

const HAT: AppItem = {
  ankama_id: 1,
  name: 'Test Hat',
  level: 200,
  type: 'Hat',
  slot: 'hat',
  effects: [],
  set_id: null,
  image_url: '/hat.png',
} as AppItem

const OTHER_HAT: AppItem = { ...HAT, ankama_id: 2, name: 'Other Hat', image_url: '/other-hat.png' }

describe('EquipmentGrid', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn().mockImplementation((media: string) => ({
      matches: false,
      media,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })))
    useDataStore.setState({ equipment: [HAT], loading: false })
    useBuildStore.setState({ selectedClass: 'iop', equipped: { hat: HAT.ankama_id } })
  })

  it('sizes each copy by the container it is rendered in, whatever the screen width', () => {
    // matchMedia says "not desktop" here; the desktop copy must still use desktop sizes, and the
    // mobile copy mobile sizes, so prerendered HTML (both copies) fits a phone before hydration.
    const { container: mobile } = render(<EquipmentGrid layout="mobile" />)
    expect((mobile.querySelector('.workshop-character') as HTMLElement).style.width).toBe('150px')
    cleanup()
    const { container: desktop } = render(<EquipmentGrid layout="desktop" />)
    expect((desktop.querySelector('.workshop-character') as HTMLElement).style.width).toBe('220px')
  })

  it('toggles an equipped item pin on right-click without opening the browser context menu', () => {
    render(<EquipmentGrid />)
    const slot = screen.getAllByRole('button', { name: /Test Hat/ })[0]

    expect(fireEvent.contextMenu(slot)).toBe(false)
    expect(useForgePicks.getState().required).toEqual([HAT.ankama_id])

    expect(fireEvent.contextMenu(slot)).toBe(false)
    expect(useForgePicks.getState().required).toEqual([])
  })

  it('continues to the next empty Dofus slot, skipping worn ones, and closes when none is left', async () => {
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    const dofus = [11, 12, 13, 14, 15, 16].map(ankama_id => ({ ...HAT, ankama_id, name: `Dofus ${ankama_id}`, slot: 'dofus', type: 'Dofus' }) as AppItem)
    useDataStore.setState({ equipment: dofus })
    useBuildStore.setState({ equipped: { dofus2: 12, dofus3: 13, dofus5: 15 } })
    render(<EquipmentGrid />)
    act(() => openSlot('dofus1'))
    const equip = (id: number) => fireEvent.click(within(screen.getByRole('dialog')).getByText(`Dofus ${id}`, { selector: '.catalog-result-open' }))
    await screen.findByRole('dialog', {}, { timeout: 15_000 })
    equip(11)
    equip(14)
    equip(16)
    expect(useBuildStore.getState().equipped).toEqual({ dofus1: 11, dofus2: 12, dofus3: 13, dofus4: 14, dofus5: 15, dofus6: 16 })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps outgoing art briefly while removal updates the actual equipment immediately', () => {
    vi.useFakeTimers()
    render(<EquipmentGrid />)
    const slot = screen.getByRole('button', { name: 'slot_hat: Test Hat' })
    expect(slot.hasAttribute('data-change')).toBe(false)

    act(() => useBuildStore.getState().unequipItem('hat'))
    expect(useBuildStore.getState().equipped.hat).toBeUndefined()
    expect(slot.getAttribute('aria-label')).toBe('slot_hat (empty_slot)')
    expect(slot.querySelector('.is-leaving img')?.getAttribute('src')).toBe('/hat.png')
    expect(slot.querySelector('.slot-art')?.getAttribute('aria-hidden')).toBe('true')
    act(() => vi.advanceTimersByTime(180))
    expect(slot.querySelector('.is-leaving')).toBeNull()
    expect(slot.hasAttribute('data-change')).toBe(false)
  })

  it('replaces art, cancels obsolete exits and does not animate metadata reloads', () => {
    vi.useFakeTimers()
    useDataStore.setState({ equipment: [HAT, OTHER_HAT] })
    render(<EquipmentGrid />)
    const slot = screen.getByRole('button', { name: 'slot_hat: Test Hat' })

    act(() => useBuildStore.getState().equipItem('hat', OTHER_HAT.ankama_id))
    expect(slot.querySelector('.is-leaving img')?.getAttribute('src')).toBe('/hat.png')
    expect(slot.querySelector('.is-current img')?.getAttribute('src')).toBe('/other-hat.png')
    expect(slot.getAttribute('aria-label')).toBe('slot_hat: Other Hat')
    act(() => vi.advanceTimersByTime(80))
    act(() => useBuildStore.getState().unequipItem('hat'))
    act(() => vi.advanceTimersByTime(60))
    act(() => useBuildStore.getState().equipItem('hat', HAT.ankama_id))
    act(() => vi.advanceTimersByTime(140))
    expect(slot.getAttribute('data-change')).toBe('equip')
    expect(slot.querySelector('.is-current img')?.getAttribute('src')).toBe('/hat.png')
    expect(slot.querySelector('.is-leaving')).toBeNull()
    act(() => vi.advanceTimersByTime(460))
    expect(slot.hasAttribute('data-change')).toBe(false)

    act(() => useDataStore.setState({ equipment: [{ ...HAT }, OTHER_HAT] }))
    expect(slot.hasAttribute('data-change')).toBe(false)
  })
})
