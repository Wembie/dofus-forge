// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import '@/test/i18n.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { reloadCombatView, setCombatView } from '@/store/useCombatView.ts'
import type { AppItem } from '@/data/loaders.ts'
import { StatsPanel } from '../StatsPanel.tsx'

const RING = { ankama_id: 999, name: 'Ring', level: 1, type: 'Ring', slot: 'ring', set_id: null,
  effects: [{ stat: 'Strength', min: 100, max: 100 }, { stat: 'Power', min: 60, max: 60 }] } as unknown as AppItem
const store = () => useBuildStore.getState()

beforeEach(() => {
  localStorage.clear()
  reloadCombatView()
  store().reset()
  store().setEquipment([RING])
  store().setSetsData([])
  store().setClass('iop')
  store().equipItem('ring1', 999)
})
afterEach(cleanup)

describe('StatsOverview characteristics', () => {
  it('shows strength with power added, and the split on hover', () => {
    render(<StatsPanel />)
    const total = screen.getByText('160')
    fireEvent.mouseEnter(total.closest('.stats-has-breakdown')!)
    expect(screen.getAllByText(/stats_power_own/).length).toBeGreaterThan(0)
  })

  it('opens the power split from the keyboard and closes it with Esc', () => {
    render(<StatsPanel />)
    const trigger = screen.getByRole('button', { name: /160/ })
    trigger.focus()
    fireEvent.click(trigger)
    expect(screen.getByRole('tooltip').textContent).toContain('stats_power_own')
    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('counts unspent points and opens the window from a characteristic', () => {
    render(<StatsPanel />)
    expect(screen.getByText(/stats_points_left/)).toBeTruthy()
    let detail: unknown = 'none'
    window.addEventListener('df:open-characteristics', e => { detail = (e as CustomEvent).detail }, { once: true })
    fireEvent.click(screen.getAllByRole('button', { name: /stats_allocate_stat/ })[1])
    expect(detail).toBe('strength')
  })

  it('initiative counts characteristics without power', () => {
    expect(store().stats!.initiative).toBe(100)
  })
})

describe('StatsOverview caps', () => {
  const FINERY = { ...RING, ankama_id: 34725, slot: 'cape', effects: [
    { stat: 'AP', min: 5, max: 0 }, { stat: 'AP Max.', min: 7, max: 0 },
    { stat: 'Dracorune not possible', min: 0, max: 0 }, { stat: 'Experience x% (excluding arenas)', min: 1, max: 0 },
  ] } as unknown as AppItem

  it('marks what goes over a lowered cap, without listing the cap as a stat', () => {
    store().setEquipment([RING, FINERY])
    store().equipItem('cape', 34725)
    expect(store().stats).toMatchObject({ ap: 7, unknownStats: {} })
    render(<StatsPanel />)
    const over = document.querySelector('.is-ap .stats-over')!
    expect(over.textContent).toBe(`▲${store().stats!.apRaw - 7}`)
    expect(document.body.textContent).not.toContain('AP Max.')
  })

  it('does not mark what a combat passive adds past the cap as wasted', () => {
    const OCHRE = { ...RING, ankama_id: 7754, type: 'Dofus', slot: 'dofus', effects: [{ stat: 'AP', min: 5, max: 0 }] } as unknown as AppItem
    store().setEquipment([RING, OCHRE])
    store().equipItem('dofus1', 7754)
    store().setPassive('7754.0', 1)
    const gear = store().stats!.apRaw
    expect(gear).toBe(12)
    setCombatView(true)
    render(<StatsPanel />)
    expect(document.querySelector('.is-ap strong')!.textContent).toBe('13')
    expect(document.querySelector('.is-ap .stats-over')).toBeNull()
  })
})
