// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'

// Counts each slot's renders through the empty-slot icon it draws.
const iconRenders = vi.hoisted(() => new Map<string, number>())
vi.mock('@/ui', async importOriginal => {
  const ui = await importOriginal<typeof import('@/ui')>()
  return {
    ...ui,
    SlotIcon: ({ slot }: { slot: string }) => {
      iconRenders.set(slot, (iconRenders.get(slot) ?? 0) + 1)
      return <i data-testid={`slot-icon-${slot}`} />
    },
  }
})

import { EquipmentGrid } from '../EquipmentGrid.tsx'
import { useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'

const HAT = { ankama_id: 1, name: 'Test Hat', level: 200, type: 'Hat', slot: 'hat', effects: [], set_id: null, image_url: '/hat.png' } as AppItem
const CAPE = { ...HAT, ankama_id: 2, name: 'Test Cape', type: 'Cape', slot: 'cape', image_url: '/cape.png' } as AppItem

beforeEach(() => {
  iconRenders.clear()
  vi.stubGlobal('matchMedia', vi.fn().mockImplementation((media: string) => ({
    matches: false, media, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  })))
  useDataStore.setState({ equipment: [HAT, CAPE], loading: false })
  useBuildStore.setState({ selectedClass: 'iop', equipped: { hat: HAT.ankama_id } })
})

afterEach(() => {
  cleanup()
  useBuildStore.getState().reset()
  useDataStore.setState({ equipment: null, loading: false })
  vi.unstubAllGlobals()
})

describe('EquipmentGrid renders', () => {
  it('changing one slot re-renders that slot only', () => {
    render(<EquipmentGrid layout="mobile" />)
    const before = new Map(iconRenders)
    expect(before.get('boots')).toBeGreaterThan(0)

    act(() => useBuildStore.getState().equipItem('cape', CAPE.ankama_id))

    for (const slot of ['boots', 'amulet', 'belt', 'shield', 'sidekick']) {
      expect(iconRenders.get(slot), slot).toBe(before.get(slot))
    }
    expect(screen.getByRole('button', { name: 'slot_cape: Test Cape' })).toBeTruthy()
  })

  it('mounts the hover card only while the slot is hovered', () => {
    render(<EquipmentGrid layout="mobile" />)
    expect(screen.queryByTestId('slot-tooltip')).toBeNull()

    const wrap = screen.getByRole('button', { name: 'slot_hat: Test Hat' }).parentElement!
    fireEvent.mouseEnter(wrap)
    expect(screen.getByTestId('slot-tooltip').textContent).toContain('Test Hat')

    fireEvent.mouseLeave(wrap)
    expect(screen.queryByTestId('slot-tooltip')).toBeNull()
  })

  it('shows the slot icon when the item image fails to load', () => {
    render(<EquipmentGrid layout="mobile" />)
    const slot = screen.getByRole('button', { name: 'slot_hat: Test Hat' })
    const img = slot.querySelector('.is-current img')!
    expect(img.getAttribute('src')).toBe('/hat.png')
    expect(slot.querySelector('[data-testid="slot-icon-hat"]')).toBeNull()

    fireEvent.error(img)

    expect(slot.querySelector('.is-current img')).toBeNull()
    expect(slot.querySelector('.is-current [data-testid="slot-icon-hat"]')).toBeTruthy()
  })
})
