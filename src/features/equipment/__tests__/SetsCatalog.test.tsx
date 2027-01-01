// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { SetsCatalog } from '../SetsCatalog.tsx'

const item = (ankama_id: number, slot: string, extra: Partial<AppItem> = {}) =>
  ({ ankama_id, name: `Item ${ankama_id}`, level: 200, type: 'Misc', slot, effects: [], set_id: null, image_url: null, ...extra }) as AppItem
const bonus = (min: number) => [{ stat: 'Power', min, max: 0 }]

const GUIRA: AppSet = { ankama_id: 1119, name: "Guira's Ashes", items: [1, 2], bonuses: { 2: bonus(80) } }
const RINGS: AppSet = { ankama_id: 5, name: 'Corruption', items: [3, 4, 5], bonuses: { 2: bonus(10), 3: bonus(20) } }
const equipment = [
  item(1, 'hat'), item(2, 'cape'),
  item(3, 'ring', { set_id: 5 }), item(4, 'ring', { set_id: 5 }), item(5, 'belt', { set_id: 5 }), item(9, 'ring'),
  item(694, 'dofus', { name: 'Crimson Dofus', ability: 'Deep Crimson:\n• When attacked, the bearer gains 1% final damage.' }),
]

beforeEach(() => {
  useDataStore.setState({ equipment, sets: [GUIRA, RINGS] })
  useBuildStore.getState().reset()
  useBuildStore.getState().setEquipment(equipment)
  useBuildStore.getState().setSetsData([GUIRA, RINGS])
  useBuildStore.getState().setClass('iop')
})
afterEach(cleanup)

const open = (id: number) => render(<MemoryRouter><SetsCatalog single open={id} onClose={() => {}} /></MemoryRouter>)

describe('SetsCatalog detail', () => {
  it('says which passive a primordial set grants', () => {
    open(1119)
    expect(screen.getByText('Deep Crimson:')).toBeTruthy()
    expect(screen.getByText(/When attacked, the bearer gains/)).toBeTruthy()
  })

  it('shows no passive for any other set', () => {
    open(5)
    expect(screen.queryByText('passives_title')).toBeNull()
  })

  it('equips the whole set around the ring already worn and reaches the tier it announces', () => {
    useBuildStore.getState().equipItem('ring1', 3)
    useBuildStore.getState().equipItem('ring2', 9)
    open(5)
    expect(document.querySelector('.set-tiers .is-reached .set-tier-count')!.textContent).toMatch(/^3/)
    fireEvent.click(document.querySelector('.catalog-equip .site-primary')!)
    expect(useBuildStore.getState().equipped).toEqual({ ring1: 3, ring2: 4, belt: 5 })
  })
})
