// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useBuildStore } from '../buildStore.ts'
import { useCombatStats } from '../useCombatStats.ts'
import { useHasPassives } from '../useCombatView.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'

const TURQUOISE = { ankama_id: 739, name: 'Turquoise Dofus', level: 160, type: 'Dofus', slot: 'dofus', effects: [], set_id: null } as unknown as AppItem
const store = () => useBuildStore.getState()

beforeEach(() => {
  store().reset()
  store().setEquipment([TURQUOISE])
  store().setSetsData([])
  store().setClass('iop')
})

describe('useCombatStats', () => {
  it('adds the passives of equipped items on top of the gear stats', () => {
    store().equipItem('dofus1', 739)
    const { result } = renderHook(() => useCombatStats())
    expect(result.current?.finalDamagePercent).toBe(0)
    act(() => store().setPassive('739.0', 6))
    expect(result.current?.finalDamagePercent).toBe(6)
    expect(store().stats?.finalDamagePercent).toBe(0)
  })

  it('ignores the setting once the item is unequipped', () => {
    store().equipItem('dofus1', 739)
    store().setPassive('739.0', 6)
    const { result } = renderHook(() => useCombatStats())
    act(() => store().unequipItem('dofus1'))
    expect(result.current?.finalDamagePercent).toBe(0)
  })

  it('counts the Dofus passive a primordial set grants, once, and drops it with the set', () => {
    const hat = { ankama_id: 1, name: 'Hat', level: 1, type: 'Hat', slot: 'hat', effects: [], set_id: 1122 } as unknown as AppItem
    const cape = { ...hat, ankama_id: 2, name: 'Cape', type: 'Cloak', slot: 'cape' } as AppItem
    store().setEquipment([TURQUOISE, hat, cape])
    store().setSetsData([{ ankama_id: 1122, name: "Tiama's Artefacts", items: [1, 2], bonuses: {} } as unknown as AppSet])
    store().equipItem('hat', 1)
    store().equipItem('cape', 2)
    store().setPassive('739.0', 6)
    const { result } = renderHook(() => useCombatStats())
    const has = renderHook(() => useHasPassives())
    expect(result.current?.finalDamagePercent).toBe(6)
    expect(has.result.current).toBe(true)
    act(() => store().equipItem('dofus1', 739))
    expect(result.current?.finalDamagePercent).toBe(6)
    act(() => { store().unequipItem('dofus1'); store().unequipItem('cape') })
    expect(result.current?.finalDamagePercent).toBe(0)
    expect(has.result.current).toBe(false)
  })
})
