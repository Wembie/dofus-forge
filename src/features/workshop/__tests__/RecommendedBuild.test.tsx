// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import { useBuildStore } from '@/store/buildStore.ts'
import { useHistoryStore } from '@/store/historyStore.ts'
import { useToastStore } from '@/store/toastStore.ts'
import { useHistory } from '@/store/useHistory.ts'
import type { AppItem } from '@/data/loaders.ts'
import type { GearData } from '@/features/class-guide/gear.ts'
import { gearBracket, gearLevels } from '@/features/class-guide/gear.ts'
import { RecommendedBuild } from '../RecommendedBuild.tsx'
import { resetClassGear } from '../recommendedBuild.ts'
import { setNoticeOn } from '@/lib/noticeSettings.ts'

const GEAR = JSON.parse(readFileSync(join(__dirname, '..', '..', '..', '..', 'public', 'data', 'class-gear.json'), 'utf8')) as GearData
const build = () => useBuildStore.getState()
const find = (id: string) => GEAR.builds.find(b => b.id === id)!

function Harness() {
  useHistory()
  return <RecommendedBuild />
}

const fetchMock = vi.fn(async () => new Response(JSON.stringify(GEAR), { status: 200 }))

beforeEach(() => {
  resetClassGear()
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  build().reset()
  useHistoryStore.getState().clear()
  useBuildStore.setState({ _equipment: [{ ankama_id: 1, name: 'x', level: 1, type: 'Hat', slot: 'hat', effects: [], set_id: null, image_url: null }] as AppItem[] })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

const offer = () => screen.queryByRole('region', { name: 'recbuild_title' })

describe('gear brackets', () => {
  it('picks the highest bracket a character can wear, or the lowest below every one', () => {
    const levels = gearLevels(GEAR.builds, 'earth')
    expect(levels).toEqual([20, 50, 80, 110, 140, 170, 200])
    expect(gearBracket(levels, 200)).toBe(200)
    expect(gearBracket(levels, 199)).toBe(170)
    expect(gearBracket(levels, 50)).toBe(50)
    expect(gearBracket(levels, 1)).toBe(20)
  })
})

describe('recommended build offer', () => {
  it('stays hidden, and fetches nothing, until a class is picked', async () => {
    render(<Harness />)
    await act(async () => {})
    expect(offer()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('hides on a grid that already has items', async () => {
    build().setClass('iop')
    build().equipItem('hat', 1)
    render(<Harness />)
    await act(async () => {})
    expect(offer()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('stays hidden while turned off in Settings, and fetches nothing', async () => {
    setNoticeOn('recommended', false)
    build().setClass('iop')
    render(<Harness />)
    await act(async () => {})
    expect(offer()).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    act(() => setNoticeOn('recommended', true))
    expect(await screen.findByRole('region', { name: 'recbuild_title' }, { timeout: 5000 })).toBeTruthy()
  })

  it('defaults to the class element and the planner level bracket', async () => {
    build().setClass('cra')
    build().setLevel(125)
    render(<Harness />)
    expect(await screen.findByRole('region', { name: 'recbuild_title' })).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const radios = await screen.findAllByRole('radio')
    expect(radios.map(r => (r as HTMLInputElement).value)).toEqual(['earth', 'fire', 'water', 'air'])
    // Cra is an air class.
    expect((screen.getByRole('radio', { checked: true }) as HTMLInputElement).value).toBe('air')
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('110')
    expect(screen.getAllByRole('option').map(o => (o as HTMLOptionElement).value)).toEqual(['20', '50', '80', '110', '140', '170', '200', 'pvp'])
  })

  it('loads the build in one undoable step and then hides', async () => {
    build().setClass('iop')
    build().setLevel(200)
    build().setBuildName('Mine')
    render(<Harness />)
    await screen.findByRole('region', { name: 'recbuild_title' })
    fireEvent.click(await screen.findByRole('radio', { name: 'stat_chance' }))
    fireEvent.click(screen.getByRole('button', { name: 'recbuild_load' }))

    const expected = find('water-200')
    expect(build().selectedClass).toBe('iop')
    expect(build().level).toBe(200)
    expect(build().buildName).toBe('Mine')
    expect(build().equipped).toEqual(expected.equipped)
    expect(build().allocated).toEqual({ ...build().allocated, ...expected.allocated })
    for (const slot of Object.keys(expected.exo)) expect(Object.keys(build().runes[slot as keyof ReturnType<typeof build>['runes']] ?? {}).length).toBeGreaterThan(0)
    expect(offer()).toBeNull()

    act(() => { useHistoryStore.getState().undo() })
    expect(build().selectedClass).toBe('iop')
    expect(Object.keys(build().equipped)).toHaveLength(0)
    expect(build().buildName).toBe('Mine')
  })

  it('takes the toast\'s undo away with the next change', async () => {
    build().setClass('iop')
    render(<Harness />)
    await screen.findByRole('region', { name: 'recbuild_title' })
    await screen.findByRole('radio', { name: 'stat_chance' })
    useToastStore.setState({ toasts: [] })
    fireEvent.click(screen.getByRole('button', { name: 'recbuild_load' }))
    expect(useToastStore.getState().toasts).toHaveLength(1)
    act(() => build().unequipItem('hat'))
    expect(useToastStore.getState().toasts).toHaveLength(0)
  })

  it('loads the PvP build and keeps a higher planner level than the bracket', async () => {
    build().setClass('sram')
    build().setLevel(60)
    render(<Harness />)
    await screen.findByRole('region', { name: 'recbuild_title' })
    const select = await screen.findByRole('combobox')
    fireEvent.change(select, { target: { value: '20' } })
    fireEvent.click(screen.getByRole('button', { name: 'recbuild_load' }))
    expect(build().level).toBe(60)
    expect(build().equipped).toEqual(find('air-20').equipped)

    act(() => { useHistoryStore.getState().undo() })
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: 'pvp' } })
    fireEvent.click(screen.getByRole('button', { name: 'recbuild_load' }))
    expect(build().level).toBe(200)
    expect(build().equipped).toEqual(find('pvp-air-200').equipped)
  })

  it('stays closed for the visit once dismissed', async () => {
    build().setClass('feca')
    const { unmount } = render(<Harness />)
    await screen.findByRole('region', { name: 'recbuild_title' })
    fireEvent.click(screen.getByRole('button', { name: 'recbuild_dismiss' }))
    expect(offer()).toBeNull()
    unmount()
    render(<Harness />)
    await act(async () => {})
    expect(offer()).toBeNull()
  })
})
