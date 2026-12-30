// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { useBuildStore, type BuildSnapshot } from '@/store/buildStore.ts'
import { useCompareStore } from '@/store/compareStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { useAuthStore } from '@/store/authStore.ts'
import { encodeSnapshot } from '@/features/share/codec.ts'

const api = vi.hoisted(() => ({ fetchBuildById: vi.fn(), fetchBuildIdByShortCode: vi.fn(), fetchMyBuilds: vi.fn() }))
vi.mock('@/features/builds/api.ts', async importOriginal => ({ ...(await importOriginal<object>()), ...api }))
const { ComparePanel } = await import('../ComparePanel.tsx')

const snap = (c: string, l: number) => ({ v: 1, c, l, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }) as unknown as BuildSnapshot
const ID = '11111111-2222-4333-8444-555555555555'
const original = { build: useBuildStore.getState(), compare: useCompareStore.getState(), auth: useAuthStore.getState(), data: useDataStore.getState() }

beforeEach(() => {
  api.fetchBuildById.mockReset().mockResolvedValue({ data: { name: 'Original', snapshot: snap('cra', 200) }, error: null })
  api.fetchBuildIdByShortCode.mockReset().mockResolvedValue(ID)
  api.fetchMyBuilds.mockReset()
  useBuildStore.getState().setClass('iop')
})
afterEach(() => {
  cleanup()
  useBuildStore.setState(original.build, true)
  useCompareStore.setState(original.compare, true)
  useAuthStore.setState(original.auth, true)
  useDataStore.setState(original.data, true)
})

async function paste(text: string) {
  render(<ComparePanel />)
  fireEvent.change(screen.getByLabelText('cmp_code_label'), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'compare' }))
}
const loaded = () => { const { classB, levelB } = useCompareStore.getState(); return { classB, levelB } }

describe('ComparePanel paste', () => {
  const inLink = encodeSnapshot(snap('sram', 150))

  it.each([
    ['a planner link', `https://dofusforge.com/?b=${inLink}`],
    ['a remix link', `https://dofusforge.com/es?b=${inLink}&fork=${ID}`],
    ['an edit link', `https://dofusforge.com/?b=${inLink}&edit=${ID}`],
    ['a link without https', `dofusforge.com/?b=${inLink}&edit=${ID}`],
    ['an old hash link', `https://dofusforge.com/#/?b=${inLink}`],
    ['the bare code', inLink],
  ])('loads the build inside %s', async (_, text) => {
    await paste(text)
    await waitFor(() => expect(loaded()).toEqual({ classB: 'sram', levelB: 150 }))
    expect(api.fetchBuildById).not.toHaveBeenCalled()
  })

  it.each(['https://dofusforge.com/b/aB3dE9xQ', 'dofusforge.com/pt/b/aB3dE9xQ'])('resolves the short link %s', async text => {
    await paste(text)
    await waitFor(() => expect(loaded()).toEqual({ classB: 'cra', levelB: 200 }))
    expect(api.fetchBuildIdByShortCode).toHaveBeenCalledWith('aB3dE9xQ')
    expect(api.fetchBuildById).toHaveBeenCalledWith(ID)
  })

  it.each([`https://dofusforge.com/build/${ID}`, ID])('loads the published build of %s', async text => {
    await paste(text)
    await waitFor(() => expect(loaded().classB).toBe('cra'))
  })

  it('says so when a short link leads nowhere', async () => {
    api.fetchBuildIdByShortCode.mockResolvedValue(null)
    await paste('https://dofusforge.com/b/aB3dE9xQ')
    expect((await screen.findByRole('alert')).textContent).toBe('cmp_err_missing')
  })
})

describe('ComparePanel differences', () => {
  const dofus = (ankama_id: number) => ({ ankama_id, name: `Dofus ${ankama_id}`, slot: 'dofus', type: 'Dofus', level: 1, effects: [], set_id: null }) as unknown as AppItem
  const ring = { ankama_id: 3, name: 'Ring', slot: 'ring', type: 'Ring', level: 1, effects: [], set_id: null } as unknown as AppItem
  const pin = () => fireEvent.click(screen.getByRole('button', { name: 'cmp_pin_current' }))

  beforeEach(() => {
    const equipment = [dofus(1), dofus(2), ring]
    useDataStore.setState({ equipment, sets: [] })
    useBuildStore.getState().setEquipment(equipment)
    useBuildStore.getState().equipItem('dofus1', 1)
    useBuildStore.getState().equipItem('dofus2', 2)
    useBuildStore.getState().equipItem('ring1', 3)
    render(<ComparePanel />)
    pin()
  })

  it('calls a build identical to itself, also with its Dofus in another order', () => {
    expect(screen.getByText('cmp_same')).toBeTruthy()
    act(() => useBuildStore.getState().swapSlots('dofus1', 'dofus2'))
    expect(screen.getByText('cmp_same')).toBeTruthy()
    expect(document.querySelector('.cmp-gear')).toBeNull()
  })

  it('shows a change in trap stats', () => {
    act(() => useBuildStore.getState().setRune('ring1', 'Trap Damage', 5))
    expect(useBuildStore.getState().stats?.trapDamage).toBe(5)
    expect(screen.queryByText('cmp_same')).toBeNull()
    expect(screen.getByText('stat_trap_damage')).toBeTruthy()
  })
})

describe('ComparePanel account builds', () => {
  it('offers a retry when they could not be loaded, not an empty account', async () => {
    api.fetchMyBuilds.mockResolvedValueOnce({ data: [], error: 'network' }).mockResolvedValueOnce({ data: [{ id: 'x', name: 'Mine', class_slug: 'iop', level: 200 }], error: null })
    useAuthStore.setState({ session: { user: { id: 'u1' } } as never })
    render(<ComparePanel />)
    expect((await screen.findByRole('alert')).textContent).toBe('explore_load_error')
    expect(screen.queryByText('cmp_account_empty')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByText('Mine')).toBeTruthy()
  })
})
