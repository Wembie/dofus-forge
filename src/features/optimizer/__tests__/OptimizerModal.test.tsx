// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import i18next from '@/test/i18n.ts'
import { NO_STATS } from '../forgeDamage.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import { OptimizerModal } from '../OptimizerModal.tsx'
import { activatedReq, makeDefaultConfig, persistConfig, STORAGE_KEY } from '../forgeConfig.ts'
import { useForgePicks } from '../forgePicks.ts'
import { decodeOrder, encodeOrder } from '../forgeShare.ts'
import { useBuildStore, useDracorunes, type SlotId } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'
import { ITEM_PASSIVES } from '@/engine/passives.ts'
import { META_MAP, useForge } from '../useForge.ts'
import type { BuildResult, OptimizerBuildBase } from '../types.ts'
import { prepareDracoCatalog } from '../dracoCatalog.ts'
import { flushRecentForges, readRecentForges, snapshotForge, writeRecentForges } from '../recentForges.ts'
import { finishForgeRun, startForgeRun } from '@/features/builds/api.ts'
import type { DracoruneMap } from '@/engine/dracorunes.ts'
import { decodeBuild, encodeBuild } from '@/features/share/codec.ts'

const sceneRenders = vi.hoisted(() => ({ count: 0 }))
vi.mock('../ForgeParts.tsx', async importOriginal => {
  const parts = await importOriginal<typeof import('../ForgeParts.tsx')>()
  return { ...parts, ForgeScene: (props: Parameters<typeof parts.ForgeScene>[0]) => { sceneRenders.count++; return parts.ForgeScene(props) } }
})

vi.mock('@/features/builds/api.ts', () => ({
  startForgeRun: vi.fn().mockResolvedValue(null),
  finishForgeRun: vi.fn().mockResolvedValue(undefined),
}))

afterEach(() => {
  cleanup()
  flushRecentForges()
  localStorage.clear()
  useBuildStore.getState().reset()
  useDataStore.setState({ equipment: null, sets: null })
  useForgePicks.setState({ required: [], banned: [] })
  vi.unstubAllGlobals()
})

const DOFUS_SLOTS: SlotId[] = ['dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6']
const DOFUS: AppItem[] = Array.from({ length: 6 }, (_, index) => ({
  ankama_id: 20 + index,
  name: `Dofus ${index + 1}`,
  level: 200,
  type: index === 0 ? 'Prysmaradite' : 'Dofus',
  slot: 'dofus',
  effects: [],
  set_id: null,
  image_url: null,
})) as AppItem[]

type ForgeInit = {
  type: 'init'
  config: { requiredItems: number[] }
  base: { equipped: Partial<Record<SlotId, number>> }
}

describe('OptimizerModal', () => {
  it.each([false, true])('starts with six pinned Dofus when their slots are locked: %s', locked => {
    const workers: FakeWorker[] = []
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      messages: unknown[] = []
      constructor() {
        workers.push(this)
      }
      postMessage(message: unknown) {
        this.messages.push(message)
      }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker)

    const equipped: Partial<Record<SlotId, number>> = {}
    if (locked) DOFUS_SLOTS.forEach((slot, index) => { equipped[slot] = DOFUS[index].ankama_id })
    useBuildStore.setState({ selectedClass: 'iop', equipped })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    useForgePicks.setState({ required: DOFUS.map(item => item.ankama_id), banned: [] })
    const config = makeDefaultConfig()
    persistConfig({
      ...config,
      intensity: 'quick',
      lockedSlots: new Set(locked ? DOFUS_SLOTS : []),
      stats: config.stats.map((stat, index) => index === 0 ? { ...stat, minimum: 1, weight: 1 } : stat),
    })

    render(
      <MemoryRouter>
        <OptimizerModal open onClose={() => {}} />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))

    expect(workers.length).toBeGreaterThan(0)
    const initMessages = workers.flatMap(worker => worker.messages)
      .filter((message): message is ForgeInit =>
        typeof message === 'object'
        && message !== null
        && 'type' in message
        && message.type === 'init'
        && 'config' in message
        && typeof message.config === 'object'
        && message.config !== null
        && 'requiredItems' in message.config
        && Array.isArray(message.config.requiredItems)
        && 'base' in message
        && typeof message.base === 'object'
        && message.base !== null
        && 'equipped' in message.base,
      )
    // With Dracorunes on (the default), only the first Worker gets the order;
    // the others start from the catalog it prepares.
    expect(initMessages).toHaveLength(config.dracorunes ? 1 : workers.length)
    expect(initMessages[0].config.requiredItems).toEqual(locked ? [] : DOFUS.map(item => item.ankama_id))
    expect(initMessages[0].base.equipped).toEqual(equipped)
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })
})

const gear = (ankama_id: number, name: string, slot: string, level = 200): AppItem =>
  ({ ankama_id, name, level, type: 'Misc', slot, effects: [], set_id: null, image_url: null }) as AppItem

describe('OptimizerModal picks', () => {
  const WAND = gear(1, 'Anomalous Wand', 'weapon')
  const HAT  = gear(2, 'Wandering Hat', 'hat', 150)
  const LOW  = gear(4, 'Wand of Dawn', 'weapon', 20)

  function open(equipped: Partial<Record<SlotId, number>> = {}) {
    useBuildStore.setState({ selectedClass: 'iop', equipped })
    useDataStore.setState({ equipment: [WAND, HAT, LOW], sets: [] })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    return screen.getByRole('combobox', { name: 'optimizer_items_search' })
  }

  it('pins the result the arrow keys reach with Enter, and clears the search', () => {
    const search = open()
    fireEvent.change(search, { target: { value: 'wand' } })
    expect(within(screen.getByRole('listbox', { name: 'fg_found' })).getAllByRole('option').map(o => o.textContent)).toEqual([
      expect.stringContaining('Anomalous Wand'), expect.stringContaining('Wand of Dawn'), expect.stringContaining('Wandering Hat'),
    ])
    fireEvent.keyDown(search, { key: 'ArrowDown' })
    fireEvent.keyDown(search, { key: 'Enter' })
    expect(useForgePicks.getState().required).toEqual([4])
    expect((search as HTMLInputElement).value).toBe('')
  })

  it('bans from the search and releases from the banned list', () => {
    const search = open()
    fireEvent.change(search, { target: { value: 'wand' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'fg_ban_item' })[2])
    expect(useForgePicks.getState().banned).toEqual([2])
    fireEvent.change(search, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'fg_allow_item' }))
    expect(useForgePicks.getState().banned).toEqual([])
  })

  it('pins the planner gear in one tap', () => {
    open({ weapon: 1 })
    const worn = screen.getByRole('group', { name: 'fg_worn_aria' })
    fireEvent.click(within(worn).getByRole('button', { name: 'fg_pin_item' }))
    expect(useForgePicks.getState().required).toEqual([1])
  })

  it('vetoes a worn piece with a right click and lifts the veto with another', () => {
    open({ weapon: 1 })
    const piece = within(screen.getByRole('group', { name: 'fg_worn_aria' })).getByRole('button', { name: 'fg_pin_item' })
    fireEvent.click(piece)
    expect(fireEvent.contextMenu(piece)).toBe(false) // the browser menu stays closed
    expect(useForgePicks.getState()).toMatchObject({ required: [], banned: [1] })
    expect(piece.getAttribute('aria-description')).toBe('fg_worn_banned')
    fireEvent.contextMenu(piece)
    expect(useForgePicks.getState()).toMatchObject({ required: [], banned: [] })
    expect(piece.getAttribute('aria-description')).toBeNull()
  })
})

describe('OptimizerModal passives', () => {
  const ABYSSAL  = gear(18043, 'Abyssal Dofus', 'dofus')
  const OCHRE    = gear(7754, 'Ochre Dofus', 'dofus')
  const PRYSM    = { ...gear(22012, 'Shiny Prysipitate', 'dofus'), type: 'Prysmaradite' } as AppItem
  const BRUMAIRE = gear(20355, "Brumaire's Shiver", 'weapon')

  function open(extra: AppItem[] = []) {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: [{ ...ABYSSAL, type: 'Dofus' }, { ...OCHRE, type: 'Dofus' }, PRYSM, BRUMAIRE, ...extra] as AppItem[], sets: [] })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    const rule = screen.getByRole('region', { name: 'optimizer_passives' })
    const count = within(rule).getByRole('checkbox', { name: 'optimizer_passives_count' }) as HTMLInputElement
    if (!count.checked) fireEvent.click(count)
    return rule
  }

  it('splits the passive items into sections that can be left out whole or item by item', () => {
    const rule = open()
    const prysm = within(rule).getByRole('checkbox', { name: 'optimizer_passive_section_prysmaradite' }) as HTMLInputElement
    expect(prysm.checked).toBe(true)
    fireEvent.click(prysm)
    expect(prysm.checked).toBe(false)
    const configure = within(rule).getAllByRole('button', { name: 'optimizer_passive_section_configure' })[0]
    expect(configure.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(configure)
    expect(configure.getAttribute('aria-expanded')).toBe('true')
    const items = within(rule).getAllByRole('checkbox').filter(box => box.closest('li ul'))
    expect(items.length).toBeGreaterThan(0)
    fireEvent.click(items[0])
    expect((items[0] as HTMLInputElement).checked).toBe(false)
  })

  it('shows and adjusts Dofus that only add final damage, including the full Vulbis cases', () => {
    const names = ['Crimson Dofus', 'Turquoise Dofus', 'Vulbis Dofus', 'Cloudy Dofus', 'Sparkling Silver Dofus', 'Dofzzbz']
    const ids = [694, 739, 6980, 8698, 20286, 31794]
    const rule = open(ids.map((id, i) => gear(id, names[i], 'dofus')))
    fireEvent.click(within(rule).getAllByRole('button', { name: 'optimizer_passive_section_configure' })[0])
    for (const name of names) expect(within(rule).getByRole('checkbox', { name })).toBeTruthy()
    const dofzzbz = within(rule).getByText('Dofzzbz').closest('li')!
    expect(within(dofzzbz).getByText('stat_final_dmg')).toBeTruthy()
    fireEvent.click(within(dofzzbz).getByRole('button', { name: 'fg_passive_tune' }))
    fireEvent.click(within(dofzzbz).getByRole('button', { name: 'passives_less' }))
    expect(within(dofzzbz).getByText('+9')).toBeTruthy()
    const vulbis = within(rule).getByText('Vulbis Dofus').closest('li')!
    fireEvent.click(within(vulbis).getByRole('button', { name: 'fg_passive_tune' }))
    expect(within(vulbis).getAllByRole('radio')).toHaveLength(3)
    fireEvent.click(within(vulbis).getAllByRole('radio')[2])
    expect(within(vulbis.querySelector('.fg-bonus')!).getByText('+20')).toBeTruthy()
  })

  it.each(['max', 'planner'] as const)('loads all combat settings in %s mode, clearing excluded and disabled passives', mode => {
    const crimson = ITEM_PASSIVES.get(694)![0].id
    const dofzzbz = ITEM_PASSIVES.get(31794)![0].id
    const turquoise = ITEM_PASSIVES.get(739)![0].id
    const cloudy = ITEM_PASSIVES.get(8698)![0].id
    const jahash = ITEM_PASSIVES.get(20362)![0].id
    useBuildStore.setState({ selectedClass: 'iop', equipped: {}, passives: { [crimson]: 8, [turquoise]: 4, [cloudy]: 1, [jahash]: 1 } })
    useDataStore.setState({ equipment: [], sets: [] })
    persistConfig({ ...makeDefaultConfig(), passives: mode, passiveExcluded: [739], passiveOverrides: { [crimson]: 5, [dofzzbz]: 3, [cloudy]: 0 } })
    const { result } = renderHook(() => useForge({ open: true, onClose: vi.fn() }))
    const build = {
      equipped: { dofus1: 694, dofus2: 31794, dofus3: 739, dofus4: 8698 },
      allocated: useBuildStore.getState().allocated,
      scrolled: useBuildStore.getState().scrolled,
      exo: {}, runes: {},
    } as BuildResult
    act(() => result.current.loadBuild(build))
    expect(useBuildStore.getState().passives).toEqual({ [crimson]: 5, [dofzzbz]: 3, [jahash]: 1 })
  })

  it('adjusts one passive inside the forge: the Ochre counts its dodge case, and can go back', () => {
    const rule = open()
    fireEvent.click(within(rule).getAllByRole('button', { name: 'optimizer_passive_section_configure' })[0])
    const ochre = within(rule).getByText('Ochre Dofus').closest('li')!
    fireEvent.click(within(ochre).getByRole('button', { name: 'fg_passive_tune' }))
    const cases = within(ochre).getAllByRole('radio')
    expect(cases).toHaveLength(3)
    expect(cases[1].getAttribute('aria-checked')).toBe('true')
    fireEvent.click(cases[2])
    expect(within(ochre).getAllByRole('radio')[2].getAttribute('aria-checked')).toBe('true')
    expect(within(ochre).getByText(/fg_passive_adjusted/)).toBeTruthy()
    const control = ITEM_PASSIVES.get(7754)![0].id
    fireEvent.click(within(ochre).getByRole('button', { name: 'fg_passive_clear' }))
    expect(within(ochre).getAllByRole('radio')[1].getAttribute('aria-checked')).toBe('true')
    fireEvent.click(within(ochre).getAllByRole('radio')[0])
    cleanup()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).passiveOverrides).toEqual({ [control]: 0 })
  })

  it('lists no section while passives are off', () => {
    const rule = open()
    fireEvent.click(within(rule).getByRole('checkbox', { name: 'optimizer_passives_count' }))
    expect(within(rule).queryAllByRole('button', { name: 'optimizer_passive_section_configure' })).toHaveLength(0)
  })

  it('resets all custom adjustments without changing excluded items or the mode', () => {
    const config = makeDefaultConfig()
    persistConfig({ ...config, passives: 'planner', passiveExcluded: [ABYSSAL.ankama_id], passiveOverrides: { [ITEM_PASSIVES.get(OCHRE.ankama_id)![0].id]: 2 } })
    const rule = open()
    fireEvent.click(within(rule).getByRole('button', { name: 'fg_passive_reset_all' }))
    expect(within(rule).queryByRole('button', { name: 'fg_passive_reset_all' })).toBeNull()
    cleanup()
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved.passiveOverrides).toEqual({})
    expect(saved.passiveExcluded).toEqual([ABYSSAL.ankama_id])
    expect(saved.passives).toBe('planner')
  })

  it('disables effect editing for excluded items and restores it when included', () => {
    const rule = open()
    const disclosure = within(rule).getAllByRole('button', { name: 'optimizer_passive_section_configure' })[0]
    fireEvent.click(disclosure)
    expect(document.getElementById(disclosure.getAttribute('aria-controls')!)).toBeTruthy()
    const ochre = within(rule).getByText('Ochre Dofus').closest('li')!
    const tune = within(ochre).getByRole('button', { name: 'fg_passive_tune' })
    fireEvent.click(tune)
    const editor = document.getElementById(tune.getAttribute('aria-controls')!)!
    fireEvent.click(within(ochre).getByRole('checkbox'))
    expect(editor.querySelector('fieldset')!.disabled).toBe(true)
    expect(within(editor).getByText('fg_passive_excluded_hint')).toBeTruthy()
    fireEvent.click(within(ochre).getByRole('checkbox'))
    expect(editor.querySelector('fieldset')!.disabled).toBe(false)
  })
})

describe('OptimizerModal Dofus slot kinds', () => {
  it('unchecks one kind, then none and all, and keeps the choice', () => {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    const { unmount } = render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    const kinds = within(screen.getByRole('region', { name: 'fg_dofus_kinds_title' }))
    const box = (name: string) => kinds.getByRole('checkbox', { name }) as HTMLInputElement
    const checked = () => ['item_type_Trophy', 'item_type_Prysmaradite', 'item_type_Dofus'].map(name => box(name).checked)
    expect(checked()).toEqual([true, true, true])

    fireEvent.click(box('item_type_Trophy'))
    expect(checked()).toEqual([false, true, true])
    fireEvent.click(kinds.getByRole('button', { name: 'optimizer_slot_clear_all' }))
    expect(checked()).toEqual([false, false, false])
    fireEvent.click(box('item_type_Dofus'))
    expect(checked()).toEqual([false, false, true])
    fireEvent.click(kinds.getByRole('button', { name: 'optimizer_slot_mark_all' }))
    expect(checked()).toEqual([true, true, true])
    fireEvent.click(box('item_type_Prysmaradite'))
    unmount()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).excludedKinds).toEqual(['Prysmaradite'])
  })
})

describe('OptimizerModal pro magesmithy', () => {
  it('offers 1–5% on every line, defaults the six damage/resistance lines to 2% and remembers choices', () => {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    const { unmount } = render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    expect(screen.queryByRole('combobox', { name: 'fg_pro_max' })).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'fg_pro_exo' }))
    const groups = screen.getAllByRole('radiogroup', { name: 'fg_pro_line_cap' })
    const steps = (g: HTMLElement) => within(g).getAllByRole('radio')
    expect(steps(groups[0]).map(b => b.getAttribute('aria-checked'))).toEqual(['false', 'false', 'false', 'false', 'true'])
    expect(groups.slice(1).map(g => steps(g).length)).toEqual([5, 5, 5, 5, 5, 5])
    for (const group of groups.slice(1)) {
      expect(steps(group).map(b => b.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false', 'false'])
    }
    fireEvent.click(steps(groups[0])[2])
    expect(steps(groups[0])[2].getAttribute('aria-checked')).toBe('true')
    fireEvent.click(steps(groups[3])[4])
    expect(steps(groups[3])[4].getAttribute('aria-checked')).toBe('true')
    expect(steps(groups[4])[1].getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('checkbox', { name: 'stat_spell_dmg' }))
    fireEvent.change(screen.getByRole('combobox', { name: 'fg_pro_max' }), { target: { value: '4' } })
    unmount()
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(saved).toMatchObject({ proExo: true, proExoMax: 4, proExoCaps: { resElemental: 3, spellDamagePercent: 5 } })
    expect(saved.proExoWeight).toBeUndefined()
    expect(saved.proExoLines).not.toContain('spellDamagePercent')
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    const restored = screen.getAllByRole('radiogroup', { name: 'fg_pro_line_cap' })
    expect(steps(restored[3])[4].getAttribute('aria-checked')).toBe('true')
    expect((steps(restored[3])[4] as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: 'stat_spell_dmg' }))
    expect((steps(restored[3])[4] as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('OptimizerModal advanced forge settings', () => {
  it('switches to the custom intensity from the preset it was running', () => {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    const { unmount } = render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    expect(screen.queryByRole('radio', { name: 'optimizer_intensity_custom' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /fg_advanced/ }))
    fireEvent.change(screen.getByRole('combobox', { name: 'fg_adv_stall' }), { target: { value: '45' } })
    expect(screen.getByRole('radio', { name: 'optimizer_intensity_custom' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText('optimizer_intensity_custom_hint')).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'optimizer_intensity_quick' }))
    expect(screen.queryByRole('radio', { name: 'optimizer_intensity_custom' })).toBeNull()
    unmount()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ intensity: 'quick', custom: { stallSec: 45, capSec: 120 } })
  })
})

describe('OptimizerModal stop rule', () => {
  afterEach(() => vi.useRealTimers())

  it('tempers once the stall window passes, longer while a minimum is missing', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const workers: { onmessage: ((e: MessageEvent) => void) | null; messages: { type: string }[] }[] = []
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      messages: { type: string }[] = []
      constructor() { workers.push(this) }
      postMessage(message: { type: string }) { this.messages.push(message) }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    const order = makeDefaultConfig()
    persistConfig({ ...order, stats: order.stats.map(r => r.stat === 'ap' ? activatedReq('ap') : r), intensity: 'custom', custom: { threads: 1, capSec: 0, stallSec: 5 } })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const report = (score: number, met: boolean) => act(() => {
      const result = { equipped: {}, stats: {}, score, meetsRequired: met, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 0, requirementsTotal: 1 }
      workers.forEach(w => w.onmessage?.({ data: { type: 'report', report: { generation: 1, evaluations: 1, bestScore: score, results: [result] } } } as MessageEvent))
    })
    const finished = () => workers.some(w => w.messages.some(m => m.type === 'finish'))
    report(-100, false)
    act(() => { vi.advanceTimersByTime(6_000) })
    report(-100, false)
    expect(finished()).toBe(false)
    act(() => { vi.advanceTimersByTime(5_000) })
    report(-100, false)
    expect(finished()).toBe(true)
  })

  it('suggests tempering once the fire cools halfway, and drops it on a better piece', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    const workers: { onmessage: ((e: MessageEvent) => void) | null }[] = []
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      constructor() { workers.push(this) }
      postMessage() {}
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    const order = makeDefaultConfig()
    persistConfig({ ...order, stats: order.stats.map(r => r.stat === 'ap' ? activatedReq('ap') : r), intensity: 'custom', custom: { threads: 1, capSec: 0, stallSec: 10 } })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const report = (score: number) => act(() => {
      const result = { equipped: {}, stats: {}, score, meetsRequired: true, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1 }
      workers.forEach(w => w.onmessage?.({ data: { type: 'report', report: { generation: 1, evaluations: 1, bestScore: score, results: [result] } } } as MessageEvent))
    })
    const temper = () => screen.getByRole('button', { name: /optimizer_temper_now/ })
    report(100)
    act(() => { vi.advanceTimersByTime(3_000) })
    report(100)
    expect(screen.queryByText('fg_temper_nudge')).toBeNull()
    expect(temper().className).not.toContain('is-nudged')
    act(() => { vi.advanceTimersByTime(3_000) })
    report(100)
    expect(screen.getByText('fg_temper_nudge')).toBeTruthy()
    expect(temper().className).toContain('is-nudged')
    report(10_000)
    act(() => { vi.advanceTimersByTime(1_000) })
    report(10_000)
    expect(screen.queryByText('fg_temper_nudge')).toBeNull()
  })
})

describe('OptimizerModal result pieces', () => {
  const AMULET = gear(40, 'Forged Amulet', 'amulet')
  const HAT = gear(41, 'Kept Hat', 'hat')

  /** Starts a forge and has its worker report one result wearing both pieces. */
  function forgeResult(lockedHat: boolean) {
    const workers: { onmessage: ((e: MessageEvent) => void) | null; sent: { type: string }[] }[] = []
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      sent: { type: string }[] = []
      constructor() { workers.push(this) }
      postMessage(msg: { type: string }) { this.sent.push(msg) }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: lockedHat ? { hat: HAT.ankama_id } : {}, runes: { hat: { Vitality: 30 } } })
    useDataStore.setState({ equipment: [AMULET, HAT], sets: [] })
    const order = makeDefaultConfig()
    persistConfig({ ...order, intensity: 'quick', lockedSlots: new Set<SlotId>(lockedHat ? ['hat'] : []), stats: order.stats.map(r => r.stat === 'ap' ? activatedReq('ap') : r) })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const result = {
      equipped: { amulet: AMULET.ankama_id, hat: HAT.ankama_id }, stats: {}, score: 10, meetsRequired: true, conditionsOk: true,
      allocated: {}, scrolled: {}, exo: { amulet: 'ap' }, runes: { amulet: { stat: 'Strength', value: 10 } }, requirementsMet: 1, requirementsTotal: 1,
    }
    act(() => {
      workers.forEach(w => w.onmessage?.({ data: { type: 'report', report: { generation: 1, evaluations: 1, bestScore: 10, results: [result] } } } as MessageEvent))
    })
    return workers
  }
  /** Hovers each piece of the first result until the tooltip names the item. */
  const piece = (name: string) => {
    const pieces = document.querySelectorAll<HTMLElement>('.fg-result .fg-pieces .fg-piece')
    for (const el of pieces) {
      fireEvent.mouseEnter(el)
      if (document.body.querySelector('.item-card')?.textContent?.includes(name)) return el
      fireEvent.mouseLeave(el)
    }
    throw new Error(`no piece for ${name} among ${pieces.length}`)
  }

  it('shows the full item card on hover, with the exo and rune the result puts on it', () => {
    forgeResult(false)
    const el = piece('Forged Amulet')
    expect(el.getAttribute('title')).toBeNull()
    const card = document.body.querySelector('.item-card')!
    expect(card.textContent).toContain('magesmithy')
    const lines = [...card.querySelectorAll('.is-runes li')].map(li => li.textContent)
    expect(lines).toEqual(['+10stat_strengthrune_tr_tag', '+1stat_ap'])
    fireEvent.mouseLeave(el)
    expect(document.body.querySelector('.item-card')).toBeNull()
  })

  it('shows the planner\'s own runes on a kept piece', () => {
    forgeResult(true)
    piece('Kept Hat')
    const lines = [...document.body.querySelectorAll('.item-card .is-runes li')].map(li => li.textContent)
    expect(lines).toEqual(['+30stat_vitality'])
  })

  it('stores what the kept pieces carried with the forge', () => {
    const workers = forgeResult(true)
    const result = { equipped: { hat: HAT.ankama_id }, stats: {}, score: 10, meetsRequired: true, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1 }
    act(() => { workers.forEach(w => w.onmessage?.({ data: { type: 'tempered', report: { generation: 1, evaluations: 1, bestScore: 10, results: [result] } } } as MessageEvent)) })
    expect(readRecentForges()[0].ks).toMatchObject({ hat: { runes: { Vitality: 30 } } })
  })

  it('relights the running search when a piece on the anvil is pinned', async () => {
    const workers = forgeResult(false)
    const first = workers.length
    fireEvent.click(piece('Forged Amulet'))
    await act(() => new Promise(r => setTimeout(r, 700)))
    expect(workers.length).toBe(first * 2) // a fresh team, lit once for the click
    const init = workers[first].sent.find(m => m.type === 'init') as unknown as { config: { requiredItems: number[] }; seedBuilds: unknown[] }
    expect(init.config.requiredItems).toEqual([AMULET.ankama_id])
    expect(init.seedBuilds).toEqual([{ amulet: AMULET.ankama_id, hat: HAT.ankama_id }]) // from what it had found
    expect(screen.getByText(/fg_log_repicked$/)).toBeTruthy()
    expect(document.querySelector('.fg-result')).not.toBeNull() // the anvil keeps the build meanwhile
    expect(screen.queryByText('optimizer_history_waiting')).toBeNull() // the chart starts from the kept build
  })

  it('shows the waiting chart after a relight that keeps no build', async () => {
    const workers = forgeResult(false)
    const first = workers.length
    fireEvent.contextMenu(piece('Forged Amulet'))
    await act(() => new Promise(r => setTimeout(r, 700)))
    expect(workers.length).toBe(first * 2)
    expect(document.querySelector('.fg-result')).toBeNull()
    expect(screen.getAllByText('optimizer_history_waiting').length).toBeGreaterThan(0)
  })

  it('says it starts over when a veto leaves none of the found builds', async () => {
    forgeResult(false)
    fireEvent.contextMenu(piece('Forged Amulet'))
    await act(() => new Promise(r => setTimeout(r, 700)))
    expect(screen.getByText(/fg_log_repicked_fresh/)).toBeTruthy()
    expect(screen.queryByText(/fg_log_repicked$/)).toBeNull()
  })

  it('keeps the found builds on a relight when a kept slot wears a vetoed piece', async () => {
    forgeResult(true)
    act(() => useForgePicks.getState().ban(HAT.ankama_id))
    await act(() => new Promise(r => setTimeout(r, 700)))
    expect(screen.getByText(/fg_log_repicked$/)).toBeTruthy()
    expect(document.querySelector('.fg-result')).not.toBeNull()
  })

  it('counts a relight as the same use of the Forge', async () => {
    vi.mocked(startForgeRun).mockClear()
    const workers = forgeResult(false)
    const first = workers.length
    fireEvent.click(piece('Forged Amulet'))
    await act(() => new Promise(r => setTimeout(r, 700)))
    expect(workers.length).toBe(first * 2)
    expect(startForgeRun).toHaveBeenCalledTimes(1)
  })

  it('leaves the furnace scene alone when a piece on the anvil is pinned', () => {
    forgeResult(false)
    const before = sceneRenders.count
    expect(before).toBeGreaterThan(0)
    fireEvent.click(piece('Forged Amulet'))
    expect(piece('Forged Amulet').getAttribute('aria-pressed')).toBe('true')
    expect(sceneRenders.count).toBe(before)
  })

  it('pins and vetoes a piece on the anvil while the search runs', () => {
    forgeResult(true)
    expect(screen.getByText('fg_anvil_picks_hint')).toBeTruthy()
    const amulet = piece('Forged Amulet')
    expect(amulet.tagName).toBe('BUTTON')
    expect(piece('Kept Hat').tagName).toBe('SPAN') // a kept slot is not the search's to pick
    fireEvent.click(amulet)
    expect(amulet.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(amulet)
    expect(amulet.getAttribute('aria-pressed')).toBe('false')
    expect(fireEvent.contextMenu(amulet)).toBe(false)
    expect(amulet.classList.contains('is-banned')).toBe(true)
    fireEvent.contextMenu(amulet)
    expect(amulet.classList.contains('is-banned')).toBe(false)
  })
})

describe('sharing an order', () => {
  function shared(): string {
    const config = makeDefaultConfig()
    return encodeOrder({ ...config, intensity: 'master', stats: config.stats.map(r => (r.stat === 'ap' ? activatedReq('ap') : r)) }, { required: [], banned: [21] }, null)
  }
  function open(orderCode: string | null = null) {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    render(<MemoryRouter><OptimizerModal open orderCode={orderCode} onClose={() => {}} /></MemoryRouter>)
  }
  const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!)

  it('loads the order a link brings, and undo brings back the one that was there', () => {
    open(shared())
    expect(screen.getByRole('status').textContent).toContain('fg_import_done')
    expect(useForgePicks.getState().banned).toEqual([21])
    cleanup()
    expect(saved().intensity).toBe('master')
    open()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('loads a pasted code, can undo it, and says when a paste is not an order', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'fg_import_order' }))
    const field = screen.getByRole('textbox', { name: 'fg_import_placeholder' })
    fireEvent.change(field, { target: { value: 'hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'fg_import_load' }))
    expect(screen.getByRole('alert').textContent).toContain('fg_import_invalid')
    fireEvent.change(field, { target: { value: `https://dofusforge.com/es?forge=${shared()}` } })
    fireEvent.click(screen.getByRole('button', { name: 'fg_import_load' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(useForgePicks.getState().banned).toEqual([21])
    fireEvent.click(screen.getByRole('button', { name: 'fg_import_undo' }))
    expect(useForgePicks.getState().banned).toEqual([])
    cleanup()
    expect(saved().intensity).toBe('standard')
  })

  it('shares a link that loads back into the same order', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'fg_share_order' }))
    const link = (screen.getByRole('textbox', { name: 'fg_share_link' }) as HTMLInputElement).value
    expect(link).toContain('?forge=f1.')
    expect(decodeOrder(link)).not.toBeNull()
  })
})

describe('OptimizerModal damage mode', () => {
  const quake = { id: 1, name: 'Quake', element: 'earth', is_variant: false, image_url: null, levels: [{ grade: 6, ap: 4, minRange: 1, maxRange: 1, maxPerTurn: 2, critChance: 15, effects: [{ element: 'earth', min: 30, max: 34, kind: 'damage' }], critEffects: [{ element: 'earth', min: 36, max: 41, kind: 'damage' }] }] }
  const gust = { id: 2, name: 'Gust', element: 'air', is_variant: false, image_url: null, levels: [{ grade: 6, ap: 3, minRange: 2, maxRange: 6, maxPerTurn: 3, critChance: 0, effects: [{ element: 'air', min: 20, max: 24, kind: 'damage' }, { element: 'air', min: 40, max: 44, kind: 'damage', delayed: 1 }] }] }
  const workers: { messages: { type: string; config?: { damage: unknown } }[] }[] = []
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null
    messages: { type: string }[] = []
    constructor() { workers.push(this) }
    postMessage(message: { type: string }) { this.messages.push(message) }
    terminate() {}
  }
  function open(config = makeDefaultConfig()) {
    workers.length = 0
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', level: 200, equipped: {} })
    useDataStore.setState({
      equipment: DOFUS, sets: [],
      spells: new Map([['iop', { classSlug: 'iop', spells: [quake, gust] }], ['common', { classSlug: 'common', spells: [] }]]) as never,
    })
    persistConfig(config)
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
  }
  afterEach(() => useDataStore.setState({ spells: new Map() }))

  it('lists every damage spell, hardest first, and sends the picked ones instead of asking for a stat', () => {
    open()
    fireEvent.click(screen.getByRole('radio', { name: 'fg_mode_damage' }))
    expect(screen.getByRole('tab', { name: 'fg_tab_spells' }).getAttribute('aria-selected')).toBe('true')
    const names = screen.getAllByRole('checkbox').map(c => c.getAttribute('aria-label')).filter(n => n === 'Quake' || n === 'Gust')
    expect(names).toEqual(['Quake', 'Gust'])
    expect(screen.getByText(/fg_damage_extra_delayed/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    expect(screen.getByRole('alert').textContent).toContain('fg_damage_no_spells')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Quake' }))
    fireEvent.click(screen.getByRole('radio', { name: 'fg_damage_hit_crit' }))
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const init = workers[0].messages.find(m => m.type === 'init')!
    expect(init.config!.damage).toEqual({
      hit: 'crit',
      spells: [{ weight: 1, critChance: 15, range: 'melee', normal: [{ element: 'earth', base: 32, share: 1 }], crit: [{ element: 'earth', base: 38.5, share: 1 }] }],
    })
  })

  it('applies benchmark rules together and retains the order passive profile and target values', async () => {
    open({ ...makeDefaultConfig(), passives: 'planner', damage: { on: true, hit: 'normal', spells: [1] } })
    const block = within(screen.getByRole('group', { name: 'fg_damage_counts' }))
    const passives = block.getByRole<HTMLInputElement>('checkbox', { name: 'fg_damage_count_passives' })
    const buffs = block.getByRole<HTMLInputElement>('checkbox', { name: 'fg_damage_count_buffs' })
    const target = block.getByRole<HTMLInputElement>('checkbox', { name: 'fg_damage_count_resistances' })
    expect([passives.checked, buffs.checked, target.checked]).toEqual([true, true, false])
    fireEvent.click(target)
    expect(block.getAllByRole('textbox')).toHaveLength(10)
    const earth = () => within(block.getByRole('row', { name: /elem_earth/ }))
    const fixed = earth().getByRole('textbox', { name: 'sim_fixed_label' })
    fireEvent.change(fixed, { target: { value: '20' } })
    fireEvent.blur(fixed)
    const pct = earth().getByRole('textbox', { name: 'sim_percent_label' })
    fireEvent.change(pct, { target: { value: '50' } })
    fireEvent.blur(pct)
    const quakeRow = screen.getByRole('checkbox', { name: 'Quake' }).closest('li')!
    expect(quakeRow.querySelector('.fg-damage-hit')?.textContent).toMatch(/5.*7/)
    fireEvent.click(block.getByRole('button', { name: 'fg_damage_benchmark_rules' }))
    expect([passives.checked, buffs.checked, target.checked]).toEqual([false, false, false])
    expect(block.queryByRole('table')).toBeNull()
    expect(quakeRow.querySelector('.fg-damage-hit')?.textContent).toMatch(/30.*34/)
    await waitFor(() => expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ passives: 'planner', damage: { spells: [1], passives: false, buffs: false } }))
    fireEvent.click(target)
    expect(earth().getByRole<HTMLInputElement>('textbox', { name: 'sim_fixed_label' }).value).toBe('20')
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const init = workers[0].messages.find(m => m.type === 'init')!
    expect(init.config).toMatchObject({ passiveEffects: [], damage: { spells: [{ resistances: { earth: { fixed: 20, percent: 50 } } }] } })
  })

  it('sets how many times each spell is cast, within its casts per turn, and sends the counts as weights', () => {
    open({ ...makeDefaultConfig(), damage: { on: true, hit: 'normal', spells: [1, 2] } })
    const row = (name: string) => within(screen.getByRole('checkbox', { name }).closest('li')!)
    const less = (name: string) => row(name).getByRole('button', { name: 'fg_damage_casts_less' }) as HTMLButtonElement
    const more = (name: string) => row(name).getByRole('button', { name: 'fg_damage_casts_more' }) as HTMLButtonElement
    expect(row('Quake').getByRole('group', { name: 'fg_damage_casts_group' })).toBeTruthy()
    expect(less('Quake').disabled).toBe(true)
    expect(screen.getByText(/fg_damage_combo/).textContent).toContain('fg_damage_combo_damage')
    expect(screen.queryByText('fg_damage_combo_over_ap')).toBeNull()
    fireEvent.click(more('Quake'))
    expect(more('Quake').disabled).toBe(true)
    expect(less('Quake').disabled).toBe(false)
    fireEvent.click(more('Gust'))
    fireEvent.click(more('Gust'))
    expect(more('Gust').disabled).toBe(true)
    expect(screen.getByText('fg_damage_combo_over_ap')).toBeTruthy()
    fireEvent.click(less('Gust'))
    expect(more('Gust').disabled).toBe(false)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Gust' }))
    expect(row('Gust').queryByRole('group')).toBeNull()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Gust' }))
    expect(less('Gust').disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const init = workers[0].messages.find(m => m.type === 'init')!
    expect((init.config!.damage as { spells: { weight: number }[] }).spells.map(s => s.weight)).toEqual([2, 1])
  })

  it('offers the automatic combo as a beta, off by default, warns it takes longer and remembers it', async () => {
    open({ ...makeDefaultConfig(), damage: { on: true, hit: 'normal', spells: [1] } })
    const toggle = screen.getByRole('checkbox', { name: /fg_auto_combo/ }) as HTMLInputElement
    expect(toggle.checked).toBe(false)
    const label = toggle.closest('label')!
    expect(within(label).getByText('fg_auto_combo_beta').className).toBe('fg-beta-badge')
    const hint = document.getElementById(toggle.getAttribute('aria-describedby')!)!
    expect(hint.textContent).toContain('fg_auto_combo_slow')
    expect(hint.textContent).toContain('fg_auto_combo_beta_note')
    fireEvent.click(toggle)
    expect(toggle.checked).toBe(true)
    await act(() => new Promise(r => setTimeout(r, 450)))
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).damage.auto).toBe(true)
  })

  it('forges again for the best rotation, shows the pass it is on, and the rotation it kept', () => {
    i18next.addResource('es', 'translation', 'fg_auto_pass', 'Pass {{pass}} of {{max}}')
    open({ ...makeDefaultConfig(), damage: { on: true, hit: 'normal', spells: [1], auto: true } })
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    expect(screen.getByText('Pass 1 of 3')).toBeTruthy()
    const damageOf = (w: (typeof workers)[number]) => (w.messages.find(m => m.type === 'init')!.config!.damage as { spells: { weight: number }[] }).spells
    expect(damageOf(workers[0]).map(s => s.weight)).toEqual([1])
    // A piece with 8 AP: Quake twice is the turn's best rotation.
    const result = {
      equipped: {}, stats: { ...NO_STATS, strength: 300, ap: 8 }, score: 10, meetsRequired: true, conditionsOk: true,
      allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 0, requirementsTotal: 0,
    }
    const temper = () => {
      const team = [...workers]
      act(() => { team.forEach(w => (w as unknown as FakeWorker).onmessage?.({ data: { type: 'tempered', report: { generation: 1, evaluations: 5, bestScore: 10, results: [result] } } } as MessageEvent)) })
      return team.length
    }
    const first = temper()
    expect(workers.length).toBe(first * 2) // the second pass lit a fresh team
    expect(screen.getByText('Pass 2 of 3')).toBeTruthy()
    expect(damageOf(workers[first]).map(s => s.weight)).toEqual([2])
    temper() // the same rotation again: the loop stops
    expect(workers.length).toBe(first * 2)
    const kept = document.querySelector('.fg-auto-combo-result')!
    expect(kept.textContent).toContain('fg_auto_combo_result')
    expect(kept.textContent).toContain('Quake')
    i18next.removeResourceBundle('es', 'translation')
  })

  it('picks the spells of the elements the order plays, and keeps minimums on their own tab', () => {
    const base = makeDefaultConfig()
    open({ ...base, stats: base.stats.map(r => (r.stat === 'agility' || r.stat === 'ap' ? activatedReq(r.stat) : r)), damage: { on: true, hit: 'expected', spells: [] } })
    expect((screen.getByRole('checkbox', { name: 'Gust' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Quake' }) as HTMLInputElement).checked).toBe(false)
    fireEvent.click(screen.getByRole('tab', { name: 'fg_tab_minimums' }))
    expect(screen.queryByRole('textbox', { name: 'fg_ley_of' })).toBeNull()
    expect(screen.getAllByRole('textbox', { name: 'fg_min_of' }).length).toBeGreaterThan(0)
  })
})

describe('OptimizerModal damage spell picks', () => {
  const spell = (id: number, name: string, element: string) => ({ id, name, element, is_variant: false, image_url: null, levels: [{ grade: 6, ap: 3, minRange: 1, maxRange: 6, maxPerTurn: 3, critChance: 0, effects: [{ element, min: 20, max: 24, kind: 'damage' }], critEffects: [] }] })
  const spells = new Map([
    ['iop', { classSlug: 'iop', spells: [spell(1, 'Quake', 'earth'), spell(2, 'Gust', 'air'), spell(3, 'Breeze', 'air')] }],
    ['cra', { classSlug: 'cra', spells: [spell(11, 'Squall', 'air'), spell(12, 'Draught', 'air')] }],
    ['common', { classSlug: 'common', spells: [] }],
  ])
  const picked = () => (screen.getAllByRole('checkbox') as HTMLInputElement[]).filter(c => c.checked && c.hasAttribute('aria-label')).map(c => c.getAttribute('aria-label')).sort()
  const check = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }))
  /** Damage mode on an order that asks for Agility: the air spells come suggested. */
  function open() {
    useBuildStore.setState({ selectedClass: 'iop', level: 200, equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [], spells: spells as never })
    const base = makeDefaultConfig()
    persistConfig({ ...base, stats: base.stats.map(r => (r.stat === 'agility' ? activatedReq('agility') : r)), damage: { on: true, hit: 'expected', spells: [] } })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    expect(picked()).toEqual(['Breeze', 'Gust'])
  }
  afterEach(() => useDataStore.setState({ spells: new Map() }))

  it('stays empty after None or after unticking the last spell, and suggests again when the mode is turned on', () => {
    open()
    fireEvent.click(screen.getByRole('button', { name: 'fg_damage_pick_none' }))
    expect(picked()).toEqual([])
    check('Quake')
    expect(picked()).toEqual(['Quake'])
    check('Quake')
    expect(picked()).toEqual([])
    fireEvent.click(screen.getByRole('radio', { name: 'fg_mode_stats' }))
    fireEvent.click(screen.getByRole('radio', { name: 'fg_mode_damage' }))
    expect(picked()).toEqual(['Breeze', 'Gust'])
  })

  it("keeps each class's own picks", () => {
    open()
    check('Gust')
    act(() => useBuildStore.setState({ selectedClass: 'cra' }))
    expect(picked()).toEqual(['Draught', 'Squall'])
    check('Squall')
    act(() => useBuildStore.setState({ selectedClass: 'iop' }))
    expect(picked()).toEqual(['Breeze'])
    act(() => useBuildStore.setState({ selectedClass: 'cra' }))
    expect(picked()).toEqual(['Draught'])
  })

  it("reopens a forge with its own spells, even before this class's spells have loaded", () => {
    useBuildStore.setState({ selectedClass: 'iop', level: 200, equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [], spells: new Map() })
    const base = makeDefaultConfig()
    const order = (picks: number[]) => ({ ...base, damage: { on: true, hit: 'expected' as const, spells: picks } })
    const forged = { equipped: {}, stats: {}, score: 10, meetsRequired: true, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1 }
    writeRecentForges([snapshotForge({ results: [forged as never], config: order([3]), selectedClass: 'iop', level: 200, counted: [] })])
    persistConfig(order([1, 2]))
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /fg_recent_title/ }))
    fireEvent.click(screen.getByRole('button', { name: 'fg_recent_open_run' }))
    act(() => useDataStore.setState({ spells: spells as never }))
    fireEvent.click(screen.getByRole('button', { name: /optimizer_adjust_order/ }))
    expect(picked()).toEqual(['Breeze'])
  })

  it('only clears the filter when the element on show is pressed again', () => {
    open()
    const air = () => screen.getAllByRole('button', { name: 'fg_damage_pick_only' }).find(b => b.textContent === 'elem_air')!
    fireEvent.click(air())
    check('Gust')
    fireEvent.click(air())
    expect(air().getAttribute('aria-pressed')).toBe('false')
    expect(picked()).toEqual(['Breeze'])
  })
})

describe('OptimizerModal pet legendary bonuses', () => {
  type Init = { type: string; config?: { passiveEffects: { id: number }[]; petBonuses: { id: string; value: number }[] } }
  const workers: { onmessage: ((e: MessageEvent) => void) | null; messages: Init[] }[] = []
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null
    messages: Init[] = []
    constructor() { workers.push(this) }
    postMessage(message: Init) { this.messages.push(message) }
    terminate() {}
  }
  function light(over: { passives: 'off' | 'max'; candidates: string[]; companion?: number }, equipment = DOFUS) {
    workers.length = 0
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: over.companion ? { companion: over.companion } : {} })
    useBuildStore.getState().setLegendaryBonus('kwakarticho.leopena', 1)
    useDataStore.setState({ equipment, sets: [] })
    const order = makeDefaultConfig()
    persistConfig({
      ...order,
      stats: order.stats.map(r => (r.stat === 'ap' || r.stat === 'agility' ? activatedReq(r.stat) : r)),
      passives: over.passives,
      companionBonusCandidates: over.candidates,
      intensity: 'custom', custom: { threads: 1, capSec: 0, stallSec: 60 },
    })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    return workers[0].messages.find(m => m.type === 'init')!.config!
  }

  it('sends every picked bonus to the engine, with no pet worn, and never the worn pet’s planner bonus', () => {
    const config = light({ passives: 'max', candidates: ['bakushana.koalak', 'magicrabe.kanig'] })
    expect(config.petBonuses.map(b => `${b.id}:${b.value}`)).toEqual(['bakushana.koalak:1', 'magicrabe.kanig:1', 'magicrabe.kanig:2', 'magicrabe.kanig:3'])
    expect(workers).toHaveLength(1)
    cleanup()
    const worn = light({ passives: 'max', candidates: [], companion: 999 })
    expect(worn.petBonuses).toEqual([])
    expect(worn.passiveEffects.some(e => e.id === 999)).toBe(false)
  })

  it('loads a build that does better without a bonus over the one its pet had', () => {
    const worn = { ...gear(999, 'Pet', 'pet'), type: 'Pet' }
    const load = (candidates: string[]) => {
      light({ passives: 'max', candidates, companion: worn.ankama_id }, [...DOFUS, worn])
      const result = { equipped: { companion: worn.ankama_id }, stats: {}, score: 10, meetsRequired: true, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1 }
      act(() => { workers[0].onmessage?.({ data: { type: 'report', report: { generation: 1, evaluations: 1, bestScore: 10, results: [result] } } } as MessageEvent) })
      fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
      cleanup()
      return useBuildStore.getState().legendaryBonus
    }
    expect(load(['bakushana.koalak'])).toBeNull()
    // Nothing to try: the planner's own pick is not the Forge's to drop.
    expect(load([])).toEqual({ id: 'kwakarticho.leopena', value: 1 })
  })

  it('tries no pet bonus with passives off', () => {
    expect(light({ passives: 'off', candidates: ['bakushana.koalak'] }).petBonuses).toEqual([])
  })

  it('lists all eleven pet bonuses with a stat', () => {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    persistConfig({ ...makeDefaultConfig(), passives: 'max' })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: 'optimizer_passive_companion_search' }))
    expect(screen.getByText('fg_passive_companion_hint')).toBeTruthy()
    const list = screen.getByText('fg_passive_companion_hint').closest('ul')!
    expect(within(list).getAllByRole('checkbox')).toHaveLength(11)
  })
})

describe('OptimizerModal Dracorune results (Dofus 3.8)', () => {
  const CLOAK: AppItem = {
    ...gear(50, 'Sinistrofu Cloak', 'cape'),
    effects: [{ stat: 'Earth Damage', min: 11, max: 15 }],
  }
  const EMERALD: AppItem = { ...gear(31564, 'Emerald Dracorune', ''), image_url: '/img/item/26031-128.png' }
  const RHINEETLE_RING: AppItem = {
    ...gear(19985, 'Rhineetle Ring', 'ring'),
    effects: [
      { stat: 'Water Damage', min: 16, max: 20, effect_id: 27 },
      { stat: 'Dracorune not possible', min: 0, max: 0, effect_id: 539 },
    ],
  }

  it('excludes forbidden variants and loads the displayed legal conversion into the first shared snapshot', () => {
    type Init = { type: string; config: Parameters<typeof prepareDracoCatalog>[0]; items: AppItem[]; sets: AppSet[]; base: OptimizerBuildBase; draco?: { applied: DracoruneMap }; prepared?: string }
    const workers: { onmessage: ((e: MessageEvent) => void) | null; messages: Init[] }[] = []
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      messages: Init[] = []
      constructor() { workers.push(this) }
      postMessage(message: Init) { this.messages.push(message) }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    const equipment = [CLOAK, RHINEETLE_RING]
    useBuildStore.getState().setEquipment(equipment)
    useBuildStore.getState().equipItem('cape', CLOAK.ankama_id)
    useDataStore.setState({ equipment, sets: [], dracorunes: new Map([[EMERALD.ankama_id, EMERALD]]) })
    const order = makeDefaultConfig()
    persistConfig({ ...order, intensity: 'quick', dracorunes: true, stats: order.stats.map(r => r.stat === 'airDamage' ? activatedReq('airDamage') : r) })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))

    // The page sends the plain catalog to the first Worker only; it expands
    // it (as the real one does), shows how far it got and sends it back with
    // which real item each copy is. The others start from that copy.
    const first = workers[0].messages.find(m => m.type === 'init')!
    expect(first.items).toBe(equipment)
    expect(first.draco).toBeTruthy()
    expect(workers.slice(1).every(w => !w.messages.length)).toBe(true)
    const prepared = prepareDracoCatalog(first.config, first.items, first.sets, first.base, first.draco!.applied)
    const catalog = JSON.stringify({ config: prepared.config, items: prepared.items, sets: prepared.sets, base: prepared.base })
    act(() => { workers[0].onmessage?.({ data: { type: 'progress', done: 1, total: 4 } } as MessageEvent) })
    expect(screen.getByRole('progressbar', { name: 'fg_prep_dracorunes' }).getAttribute('aria-valuenow')).toBe('25')
    act(() => { workers[0].onmessage?.({ data: { type: 'prepared', catalog, variants: structuredClone(prepared.variants) } } as MessageEvent) })
    expect(workers.slice(1).map(w => w.messages.find(m => m.type === 'init')?.prepared)).toEqual(workers.slice(1).map(() => catalog))
    act(() => {
      workers.forEach(w => w.onmessage?.({ data: { type: 'ready' } } as MessageEvent))
    })
    expect(workers.every(w => w.messages.some(m => m.type === 'run'))).toBe(true)
    expect(screen.getByRole('progressbar', { name: 'optimizer_heat' })).toBeTruthy()

    // The search gets a synthetic Earth -> Air copy of the cloak, under a new id.
    const items = prepared.items as (AppItem & { identity_id?: number })[]
    const variant = items.find(it => it.identity_id === CLOAK.ankama_id && it.effects.some(e => e.stat === 'Air Damage'))!
    expect(variant.ankama_id).not.toBe(CLOAK.ankama_id)
    expect(items.some(it => it.ankama_id === RHINEETLE_RING.ankama_id)).toBe(true)
    expect(items.some(it => it.identity_id === RHINEETLE_RING.ankama_id)).toBe(false)

    const result = {
      equipped: { cape: variant.ankama_id }, stats: { airDamage: 15 }, score: 10, meetsRequired: true, conditionsOk: true,
      allocated: useBuildStore.getState().allocated, scrolled: useBuildStore.getState().scrolled,
      exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1,
    }
    act(() => {
      workers.forEach(w => w.onmessage?.({ data: { type: 'report', report: { generation: 1, evaluations: 1, bestScore: 10, results: [result] } } } as MessageEvent))
    })

    const pieces = document.querySelectorAll<HTMLElement>('.fg-result .fg-pieces .fg-piece')
    expect(pieces).toHaveLength(1)
    fireEvent.mouseEnter(pieces[0])
    const card = document.body.querySelector('.item-card')!
    expect(card.textContent).toContain('Sinistrofu Cloak')
    expect(card.querySelector('img[src$="26031-128.png"]')).not.toBeNull()

    const snapshots: string[] = []
    const unsubscribe = useBuildStore.subscribe(state => snapshots.push(encodeBuild(state)))
    fireEvent.click(screen.getByRole('button', { name: /optimizer_load_build/ }))
    unsubscribe()
    expect(useBuildStore.getState().stats?.airDamage).toBe(result.stats.airDamage)
    expect(snapshots).toHaveLength(1)
    const saved = decodeBuild(snapshots[0])!
    expect(saved.dr?.cape).toMatchObject({ i: CLOAK.ankama_id, f: 'earth', t: 'air' })
    act(() => {
      useBuildStore.getState().reset()
      useBuildStore.getState().applySnapshot(saved)
    })
    expect(useBuildStore.getState().stats?.airDamage).toBe(result.stats.airDamage)
    useDataStore.setState({ dracorunes: new Map() })
  })

  it('forges the same order again from the catalog it already prepared', () => {
    type Init = { type: string; draco?: unknown; prepared?: string }
    const workers: { onmessage: ((e: MessageEvent) => void) | null; messages: Init[] }[] = []
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      messages: Init[] = []
      constructor() { workers.push(this) }
      postMessage(message: Init) { this.messages.push(message) }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: [CLOAK], sets: [] })
    const order = makeDefaultConfig()
    persistConfig({ ...order, intensity: 'quick', dracorunes: true, stats: order.stats.map(r => r.stat === 'airDamage' ? activatedReq('airDamage') : r) })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const count = workers.length
    act(() => { workers[0].onmessage?.({ data: { type: 'prepared', catalog: '{"kept":true}', variants: new Map() } } as MessageEvent) })
    fireEvent.click(screen.getByRole('button', { name: /optimizer_extinguish/ }))

    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const again = workers.slice(count).map(w => w.messages.find(m => m.type === 'init')!)
    expect(again).toHaveLength(count)
    expect(again.every(m => m.prepared === '{"kept":true}' && !m.draco)).toBe(true)
    expect(screen.queryByRole('progressbar', { name: 'fg_prep_dracorunes' })).toBeNull()
  })

  it('counts the 3.8 rules and the conversion on a kept piece without searching Dracorunes', async () => {
    type Init = { type: string; draco?: unknown; config: { prune?: boolean }; items: (AppItem & { identity_id?: number; stat_caps: number[] })[]; sets: { ankama_id: number; dofus_id: number | null }[]; base: OptimizerBuildBase }
    const workers: { onmessage: ((e: MessageEvent) => void) | null; messages: Init[] }[] = []
    class FakeWorker {
      onmessage: ((event: MessageEvent) => void) | null = null
      messages: Init[] = []
      constructor() { workers.push(this) }
      postMessage(message: Init) { this.messages.push(message) }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker)
    const amulet = gear(40, 'Forged Amulet', 'amulet')
    const wings: AppItem = { ...gear(41, 'Capped Wings', 'hat'), effects: [{ stat: 'MP Max.', min: 4, max: 0 }] }
    const equipment = [CLOAK, amulet, wings]
    useBuildStore.setState({ selectedClass: 'iop', equipped: { cape: CLOAK.ankama_id } })
    useDracorunes.setState({ applied: { cape: { itemId: CLOAK.ankama_id, rune: { kind: 'element', from: 'earth', to: 'air' } } } })
    useDataStore.setState({ equipment, sets: [{ ankama_id: 1122, name: 'Set', items: [], bonuses: {} }] as unknown as AppSet[] })
    const order = makeDefaultConfig()
    persistConfig({ ...order, intensity: 'quick', dracorunes: false, lockedSlots: new Set<SlotId>(['cape']), stats: order.stats.map(r => r.stat === 'airDamage' ? activatedReq('airDamage') : r) })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))

    const count = workers.length
    const inits = workers.map(w => w.messages.find(m => m.type === 'init')!)
    expect(inits.every(m => m.items && !m.draco)).toBe(true)
    const { config, items, sets, base } = inits[0]
    expect(config.prune).toBeUndefined() // the engine prunes unless told not to
    expect(items.find(it => it.ankama_id === wings.ankama_id)!.stat_caps).toEqual([12, 4, 6, 6])
    expect(sets[0].dofus_id).toBe(739)
    const copies = items.filter(it => it.identity_id != null)
    expect(copies).toHaveLength(1)
    expect(copies[0].effects.map(e => e.stat)).toContain('Air Damage')
    expect(base.equipped.cape).toBe(copies[0].ankama_id)

    const result = { equipped: { cape: copies[0].ankama_id, amulet: amulet.ankama_id }, stats: {}, score: 10, meetsRequired: true, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1 }
    act(() => { workers.forEach(w => w.onmessage?.({ data: { type: 'report', report: { generation: 1, evaluations: 1, bestScore: 10, results: [result] } } } as MessageEvent)) })
    const pieces = () => [...document.querySelectorAll<HTMLElement>('.fg-result .fg-pieces .fg-piece')]
    expect(pieces()).toHaveLength(2)
    // Pinning a piece relights the fire: the build found so far stays, as the
    // kept piece's copy goes by the same id.
    fireEvent.click(pieces().find(el => { fireEvent.mouseEnter(el); const hit = document.body.querySelector('.item-card')?.textContent?.includes('Forged Amulet'); fireEvent.mouseLeave(el); return hit })!)
    await act(() => new Promise(r => setTimeout(r, 700)))
    expect(workers.length).toBe(count * 2)
    expect(pieces()).toHaveLength(2)
    useDracorunes.setState({ applied: {} })
  })
})

describe('OptimizerModal order fields', () => {
  /** An order with one goal, Strength at least 100, open on its row. */
  function open() {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    const order = makeDefaultConfig()
    persistConfig({ ...order, stats: order.stats.map(r => (r.stat === 'strength' ? { ...r, minimum: 100, weight: 1 } : r)) })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
  }
  const field = (name: string) => screen.getByRole('textbox', { name }) as HTMLInputElement
  const type = (name: string, value: string) => {
    fireEvent.change(field(name), { target: { value } })
    fireEvent.blur(field(name))
  }

  it('shows the stored value when the typed one was not taken', () => {
    open()
    type('fg_cap_of', '0')
    expect(field('fg_cap_of').value).toBe('')
    type('optimizer_max_level_hint', '250')
    expect(field('optimizer_max_level_hint').value).toBe('200')
    type('optimizer_max_level_hint', '150')
    expect(field('optimizer_max_level_hint').value).toBe('150')
  })

  it('warns on the row when a strict cap is below its minimum', () => {
    open()
    type('fg_cap_of', '90')
    expect(screen.queryByLabelText('optimizer_cap_below_min_hint')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'fg_strict_of' }))
    expect(screen.getByLabelText('optimizer_cap_below_min_hint')).toBeTruthy()
    type('fg_cap_of', '100')
    expect(screen.queryByLabelText('optimizer_cap_below_min_hint')).toBeNull()
  })
})

describe('OptimizerModal reforge', () => {
  type Msg = { type: string; seedBuilds?: unknown[]; builds?: unknown[]; config?: Parameters<typeof prepareDracoCatalog>[0] }
  const workers: { onmessage: ((e: MessageEvent) => void) | null; messages: Msg[] }[] = []
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null
    messages: Msg[] = []
    constructor() { workers.push(this) }
    postMessage(message: Msg) { this.messages.push(message) }
    terminate() {}
  }
  const send = (w: number, data: unknown) => act(() => { workers[w].onmessage?.({ data } as MessageEvent) })
  const build = (equipped: object, over: object = {}) => ({
    equipped, stats: {}, score: 50, meetsRequired: true, conditionsOk: true, exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1,
    allocated: useBuildStore.getState().allocated, scrolled: useBuildStore.getState().scrolled, ...over,
  })
  const CLOAK: AppItem = { ...gear(50, 'Sinistrofu Cloak', 'cape'), effects: [{ stat: 'Earth Damage', min: 11, max: 15 }] }
  const order = (dracorunes: boolean) => {
    const c = makeDefaultConfig()
    return { ...c, dracorunes, stats: c.stats.map(r => (r.stat === 'airDamage' ? activatedReq('airDamage') : r)), intensity: 'custom' as const, custom: { threads: 2, capSec: 0, stallSec: 60 } }
  }
  function open(equipment: AppItem[]) {
    workers.length = 0
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment, sets: [] })
    return render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
  }

  it('starts from the forged builds with the pinned ring in its slot, and keeps them on the anvil', () => {
    persistConfig(order(false))
    open([gear(60, 'First Ring', 'ring'), gear(61, 'Second Ring', 'ring')])
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const forged = { type: 'tempered', report: { generation: 1, evaluations: 1, bestScore: 50, results: [build({ ring1: 60, ring2: 61 })] } }
    send(0, forged)
    send(1, forged)
    act(() => useForgePicks.getState().require(61))
    fireEvent.click(screen.getByRole('button', { name: /optimizer_reforge/ }))
    expect(workers[2].messages[0].seedBuilds).toEqual([{ ring1: 61, ring2: 60 }])
    expect(document.querySelector('.fg-result .fg-quality b')?.textContent).toBe('50')
    // A worse report does not take its place.
    send(2, { type: 'report', report: { generation: 1, evaluations: 1, bestScore: 20, results: [build({ ring1: 61 }, { score: 20 })] } })
    expect(document.querySelector('.fg-result .fg-quality b')?.textContent).toBe('50')
  })

  it('says why Reforge does not start when the pinned pieces do not fit together', () => {
    persistConfig(order(false))
    open([gear(60, 'First Hat', 'hat'), gear(61, 'Second Hat', 'hat')])
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const forged = { type: 'tempered', report: { generation: 1, evaluations: 1, bestScore: 50, results: [build({ hat: 60 })] } }
    send(0, forged)
    send(1, forged)
    act(() => { useForgePicks.getState().require(60); useForgePicks.getState().require(61) })
    fireEvent.click(screen.getByRole('button', { name: /optimizer_reforge/ }))
    expect(workers).toHaveLength(2)
    expect(screen.getByRole('alert').textContent).toContain('optimizer_items_conflicts')
  })

  it('starts a reopened forge from its Dracorune pieces, not from the plain ones', () => {
    const cape = { itemId: CLOAK.ankama_id, rune: { kind: 'element', from: 'earth', to: 'air' } as const }
    writeRecentForges([snapshotForge({ results: [build({ cape: CLOAK.ankama_id }, { dracorunes: { cape } }) as never], config: order(true), selectedClass: 'iop', level: 200, counted: [] })])
    open([CLOAK])
    fireEvent.click(screen.getByRole('button', { name: /fg_recent_title/ }))
    fireEvent.click(screen.getByRole('button', { name: 'fg_recent_open_run' }))
    fireEvent.click(screen.getByRole('button', { name: /optimizer_reforge/ }))
    const init = workers[0].messages[0]
    const base = { selectedClass: 'iop', level: 200, equipped: {}, runes: {}, allocated: {}, scrolled: {} } as unknown as OptimizerBuildBase
    const { variants } = prepareDracoCatalog(init.config!, [CLOAK], [], base, {})
    send(0, { type: 'prepared', catalog: '{}', variants })
    const copy = [...variants].find(([, v]) => v.rune.kind === 'element' && v.rune.from === 'earth' && v.rune.to === 'air' && !v.fixedRune)![0]
    expect(workers[0].messages.find(m => m.type === 'inject')?.builds).toEqual([{ cape: copy }])
    expect(workers[1].messages.find(m => m.type === 'init')?.seedBuilds).toEqual([{ cape: copy }])
  })
})

describe('OptimizerModal smith scale', () => {
  it('shows the ten heaviest stats and opens the rest on demand', () => {
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: [], sets: [] })
    const order = makeDefaultConfig()
    // Vitality is never a goal of its own (loading folds it into HP).
    const shown = order.stats.filter(r => META_MAP.has(r.stat) && r.stat !== 'vitality').slice(0, 13).map(r => r.stat)
    persistConfig({ ...order, stats: order.stats.map(r => shown.includes(r.stat) ? { ...r, weight: shown.indexOf(r.stat) + 1 } : r) })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    const scale = screen.getByRole('region', { name: 'optimizer_scale_title' })
    expect(within(scale).getAllByRole('listitem')).toHaveLength(10)
    const toggle = within(scale).getByRole('button', { name: /optimizer_scale_more/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(toggle)
    expect(within(scale).getAllByRole('listitem')).toHaveLength(13)
    fireEvent.click(within(scale).getByRole('button', { name: /optimizer_scale_less/ }))
    expect(within(scale).getAllByRole('listitem')).toHaveLength(10)
  })
})

describe('OptimizerModal workers that stop', () => {
  afterEach(() => vi.useRealTimers())
  type Msg = { type: string; [k: string]: unknown }
  const workers: { onmessage: ((e: MessageEvent) => void) | null; onerror: ((e: unknown) => void) | null; messages: Msg[] }[] = []
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null
    onerror: ((event: unknown) => void) | null = null
    onmessageerror: (() => void) | null = null
    messages: Msg[] = []
    constructor() { workers.push(this) }
    postMessage(message: Msg) { this.messages.push(message) }
    terminate() {}
  }
  const result = (score: number) => ({ equipped: { amulet: DOFUS[0].ankama_id }, stats: {}, score, meetsRequired: true, conditionsOk: true, allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1 })
  const send = (w: number, data: unknown) => act(() => { workers[w].onmessage?.({ data } as MessageEvent) })
  const report = (w: number, score: number) => send(w, { type: 'report', report: { generation: 1, evaluations: 1, bestScore: score, results: [result(score)] } })
  function light(over: { threads: number; capSec?: number; dracorunes?: boolean }) {
    workers.length = 0
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: DOFUS, sets: [] })
    const order = makeDefaultConfig()
    persistConfig({ ...order, dracorunes: over.dracorunes ?? false, stats: order.stats.map(r => r.stat === 'ap' ? activatedReq('ap') : r), intensity: 'custom', custom: { threads: over.threads, capSec: over.capSec ?? 0, stallSec: 60 } })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
  }
  const shownScore = () => document.querySelector('.fg-result .fg-quality b')?.textContent

  it('goes on with the other Workers when one stops, and keeps what every one found', () => {
    light({ threads: 2 })
    expect(workers).toHaveLength(2)
    send(0, { type: 'ready' })
    send(1, { type: 'ready' })
    expect(workers.every(w => w.messages.some(m => m.type === 'run'))).toBe(true)
    report(0, 50)
    send(0, { type: 'error', message: 'wasm-run-failed' })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByText(/fg_log_worker_lost/)).toBeTruthy()
    act(() => { workers[1].onerror?.({ preventDefault() {} }) })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.querySelectorAll('.fg-result').length).toBeGreaterThan(0)
    expect(shownScore()).toBe('50')
  })

  it('gives up on an engine that never starts (a hung .wasm), but not while the catalog reports progress', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    light({ threads: 2 })
    act(() => { vi.advanceTimersByTime(30_000) })
    send(0, { type: 'progress', done: 1, total: 2 })
    act(() => { vi.advanceTimersByTime(30_000) })
    expect(screen.queryByRole('alert')).toBeNull()
    act(() => { vi.advanceTimersByTime(16_000) })
    expect(screen.getByRole('alert').textContent).toContain('fg_engine_stopped')
    expect(screen.getByRole('button', { name: /optimizer_light_forge/ })).toBeTruthy()
  })

  it('keeps waiting for a search that started, however long it runs', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    light({ threads: 1 })
    send(0, { type: 'ready' })
    act(() => { vi.advanceTimersByTime(120_000) })
    expect(screen.queryByText(/fg_engine_stopped/)).toBeNull()
  })

  it('says why it cannot light when the game data has not loaded', () => {
    light({ threads: 1 })
    cleanup()
    workers.length = 0
    useDataStore.setState({ equipment: null, sets: null })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    expect(screen.getByRole('alert').textContent).toContain('fg_data_missing')
    expect(workers).toHaveLength(0)
  })

  it('stops with a message only when no Worker is left and nothing was found', () => {
    light({ threads: 1 })
    send(0, { type: 'error', message: 'wasm-unavailable' })
    expect(screen.getByRole('alert').textContent).toContain('optimizer_wasm_unavailable')
    cleanup()
    light({ threads: 1 })
    act(() => { workers[0].onerror?.({ preventDefault() {} }) })
    expect(screen.getByRole('alert').textContent).toContain('fg_engine_stopped')
  })

  it('keeps the builds on the anvil when every Worker fails right after a relight', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    for (const fail of [() => act(() => { workers[1].onerror?.({ preventDefault() {} }) }), () => act(() => { vi.advanceTimersByTime(46_000) })]) {
      vi.mocked(finishForgeRun).mockClear()
      light({ threads: 1 })
      send(0, { type: 'ready' })
      act(() => { vi.advanceTimersByTime(10_000) })
      report(0, 50)
      act(() => useForgePicks.getState().require(DOFUS[0].ankama_id))
      act(() => { vi.advanceTimersByTime(700) })
      expect(workers).toHaveLength(2)
      fail()
      // The builds stay, and the player hears that this search never ran.
      expect(screen.getByRole('alert').textContent).toContain('fg_engine_stopped')
      expect(screen.getByText('optimizer_forged_title')).toBeTruthy()
      expect(readRecentForges()[0].c[0].q).toBe(50)
      // The time before the relight counts too.
      expect(vi.mocked(finishForgeRun).mock.calls[0][1].seconds).toBeGreaterThan(10)
      cleanup()
      useForgePicks.setState({ required: [], banned: [] })
    }
  })

  it('does not mark a candidate of the last forge when a build is loaded during the next search', () => {
    light({ threads: 1 })
    send(0, { type: 'ready' })
    report(0, 50)
    send(0, { type: 'tempered', report: { generation: 1, evaluations: 1, bestScore: 50, results: [result(50)] } })
    expect(readRecentForges()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_forge_again/ }))
    send(1, { type: 'ready' })
    report(1, 60)
    fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
    expect(readRecentForges()).toHaveLength(1)
    expect(readRecentForges()[0].ap).toBeUndefined()
  })

  it('redraws the search at most every 250 ms, always ending on the latest report', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    light({ threads: 1 })
    send(0, { type: 'ready' })
    report(0, 10)
    expect(shownScore()).toBe('10')
    act(() => { vi.advanceTimersByTime(100) })
    report(0, 20)
    report(0, 30)
    expect(shownScore()).toBe('10')
    act(() => { vi.advanceTimersByTime(200) })
    expect(shownScore()).toBe('30')
  })

  /** A build wearing one Dofus, meeting `met` of 3 goals. */
  const piece = (id: number, score: number, met: number) => ({
    equipped: { dofus2: id }, stats: {}, score, meetsRequired: met === 3, conditionsOk: true,
    allocated: {}, scrolled: {}, exo: {}, runes: {}, requirementsMet: met, requirementsTotal: 3,
  })
  const reportBuilds = (w: number, ...results: ReturnType<typeof piece>[]) =>
    send(w, { type: 'report', report: { generation: 1, evaluations: 1, bestScore: results[0]?.score ?? 0, results } })
  // The results show every kept build as a candidate, one at a time: read each card's quality through the dots.
  const candidateScores = () => {
    const dots = screen.getAllByRole('radio')
    const out = dots.map(dot => { fireEvent.click(dot); return document.querySelector('.fg-result .fg-quality-toggle b')?.textContent })
    fireEvent.click(dots[0])
    return out
  }
  // The anvil shows only the top while forging; tempering lists every kept build.
  const temper = (...live: number[]) => {
    fireEvent.click(screen.getByRole('button', { name: /optimizer_temper_now/ }))
    live.forEach(w => send(w, { type: 'tempered', report: { generation: 1, evaluations: 1, bestScore: 0, results: [] } }))
  }
  const chartPoints = () => Number(document.querySelector('.fg-history-chart')?.getAttribute('aria-valuemax') ?? -1) + 1

  it('keeps the best quality on top, also when a report leaves it out', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    light({ threads: 2 })
    send(0, { type: 'ready' })
    send(1, { type: 'ready' })
    reportBuilds(0, piece(21, -20, 1))
    expect(shownScore()).toBe('-20')
    expect(chartPoints()).toBe(1)
    act(() => { vi.advanceTimersByTime(300) })
    // More goals but less quality: the -20 build stays on top.
    reportBuilds(1, piece(22, -200, 2))
    act(() => { vi.advanceTimersByTime(300) })
    expect(shownScore()).toBe('-20')
    expect(chartPoints()).toBe(1)
    reportBuilds(1, piece(23, -10, 1))
    act(() => { vi.advanceTimersByTime(300) })
    expect(shownScore()).toBe('-10')
    expect(chartPoints()).toBe(2)
    // The Worker that found it reports other builds now: the top does not flicker.
    reportBuilds(1, piece(25, -300, 2))
    act(() => { vi.advanceTimersByTime(300) })
    expect(shownScore()).toBe('-10')
    expect(chartPoints()).toBe(2)
    reportBuilds(0, piece(24, 5, 3))
    act(() => { vi.advanceTimersByTime(300) })
    expect(shownScore()).toBe('5')
    expect(chartPoints()).toBe(3)
    temper(0, 1)
    expect(candidateScores()).toEqual(['5', '-10', '-20', '-200', '-300'])
    // The shown candidate's pieces drop into place, again on every pick (the card remounts).
    expect([...document.querySelectorAll('.fg-pieces')].map(p => p.classList.contains('is-landing'))).toEqual([true])
    const first = document.querySelector('.fg-pieces.is-landing')
    fireEvent.click(screen.getAllByRole('radio')[1])
    expect(document.querySelectorAll('.fg-pieces.is-landing')).toHaveLength(1)
    fireEvent.click(screen.getAllByRole('radio')[0])
    expect(document.querySelectorAll('.fg-pieces.is-landing')).toHaveLength(1)
    expect(document.querySelector('.fg-pieces.is-landing')).not.toBe(first)
  })

  it('drops the kept builds with a piece vetoed during the search, for good', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    light({ threads: 1 })
    send(0, { type: 'ready' })
    reportBuilds(0, piece(21, -20, 2), piece(22, -50, 1))
    expect(shownScore()).toBe('-20')
    act(() => { useForgePicks.getState().ban(21) })
    act(() => { vi.advanceTimersByTime(700) })
    expect(workers).toHaveLength(2)
    expect(shownScore()).toBe('-50')
    expect(chartPoints()).toBe(1) // the chart starts from the kept build
    send(1, { type: 'ready' })
    reportBuilds(1, piece(23, -80, 1))
    act(() => { vi.advanceTimersByTime(300) })
    expect(shownScore()).toBe('-50')
    expect(chartPoints()).toBe(1)
    temper(1)
    expect(candidateScores()).toEqual(['-50', '-80'])
  })

  it('counts the time limit from the search, not from the Dracorune preparation', () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
    light({ threads: 2, capSec: 30, dracorunes: true })
    const finished = () => workers.some(w => w.messages.some(m => m.type === 'finish'))
    expect(workers[0].messages.some(m => m.type === 'init' && 'draco' in m)).toBe(true)
    act(() => { vi.advanceTimersByTime(40_000) })
    expect(finished()).toBe(false)
    send(0, { type: 'prepared', catalog: '{}', variants: new Map() })
    expect(workers[1].messages.some(m => m.type === 'init' && m.prepared === '{}')).toBe(true)
    send(0, { type: 'ready' })
    send(1, { type: 'ready' })
    act(() => { vi.advanceTimersByTime(29_000) })
    expect(finished()).toBe(false)
    act(() => { vi.advanceTimersByTime(2_000) })
    expect(finished()).toBe(true)
  })
})

describe('OptimizerModal rune choice', () => {
  type Init = { type: string; draco?: { kinds?: string[] }; config?: { transcendence: boolean; transcendenceStats: string[] | null }; items?: (AppItem & { forge_runes?: unknown })[] }
  const workers: { messages: Init[] }[] = []
  class FakeWorker {
    onmessage: ((event: MessageEvent) => void) | null = null
    messages: Init[] = []
    constructor() { workers.push(this) }
    postMessage(message: Init) { this.messages.push(message) }
    terminate() {}
  }
  const HAT = gear(70, 'Strong Hat', 'hat')
  function open(over: Partial<ReturnType<typeof makeDefaultConfig>> = {}) {
    workers.length = 0
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: [HAT], sets: [], dracorunes: new Map() })
    const order = makeDefaultConfig()
    persistConfig({ ...order, intensity: 'quick', ...over, stats: order.stats.map(r => (r.stat === 'strength' ? activatedReq('strength') : r)) })
    return render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
  }
  const inits = () => workers.flatMap(w => w.messages.filter(m => m.type === 'init'))
  const kindBox = (kind: string) => screen.getByRole('checkbox', { name: `beta_draco_${kind}` }) as HTMLInputElement

  it('offers the six Dracorunes, all ticked, only while Dracorunes are on', () => {
    open()
    const list = screen.getByRole('list', { name: 'fg_draco_kinds_pick' })
    expect(within(list).getAllByRole('checkbox').map(b => (b as HTMLInputElement).checked)).toEqual([true, true, true, true, true, true])
    expect(['air', 'earth', 'fire', 'water', 'ivory', 'ebony'].map(k => kindBox(k).checked)).toEqual([true, true, true, true, true, true])
    fireEvent.click(screen.getByRole('checkbox', { name: 'fg_dracorunes' }))
    expect(screen.queryByRole('list', { name: 'fg_draco_kinds_pick' })).toBeNull()
  })

  it('shows the Dracorune names and art the Dracorunes tab uses', () => {
    workers.length = 0
    open()
    act(() => useDataStore.setState({ dracorunes: new Map([[31564, { ...gear(31564, 'Emerald Dracorune', ''), image_url: '/img/emerald.png' }]]) }))
    const emerald = screen.getByRole('checkbox', { name: 'Emerald Dracorune' }).closest('label')!
    expect(emerald.querySelector('img')?.getAttribute('src')).toBe('/img/emerald.png')
    useDataStore.setState({ dracorunes: new Map() })
  })

  it('searches only the Dracorunes left ticked, and none when every one is off', () => {
    const { unmount } = open()
    fireEvent.click(kindBox('air'))
    fireEvent.click(kindBox('ebony'))
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    expect(inits()).toHaveLength(1)
    expect(inits()[0].draco?.kinds).toEqual(['earth', 'fire', 'water', 'ivory'])
    fireEvent.click(screen.getByRole('button', { name: /optimizer_extinguish/ }))
    unmount()
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).dracoruneKinds).toEqual(['earth', 'fire', 'water', 'ivory'])

    // Opened again, the Forger keeps the choice.
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    expect(kindBox('air').checked).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'fg_rune_pick_none_aria' }))
    expect(screen.getByText('fg_draco_kinds_none')).toBeTruthy()
    workers.length = 0
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    // Nothing to convert: every Worker gets the plain catalog, as with Dracorunes off.
    expect(inits().length).toBe(workers.length)
    expect(inits().every(m => !m.draco)).toBe(true)
  })

  it('places only the transcendence runes left ticked', () => {
    open({ dracorunes: false })
    expect(screen.queryByRole('checkbox', { name: 'stat_power' })).toBeNull()
    const summary = screen.getByText('fg_trans_runes_pick').closest('summary')!
    const details = summary.closest('details')!
    act(() => {
      details.open = true
      details.dispatchEvent(new Event('toggle'))
    })
    const list = screen.getByRole('list', { name: 'fg_trans_runes_pick' })
    expect(within(list).getAllByRole('checkbox')).toHaveLength(36)
    fireEvent.click(within(details).getByRole('button', { name: 'fg_rune_pick_none_aria' }))
    expect(screen.getByText('fg_trans_runes_none')).toBeTruthy()
    fireEvent.click(within(list).getByRole('checkbox', { name: 'stat_vitality' }))
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const [first] = inits()
    expect(first.config).toMatchObject({ transcendence: true, transcendenceStats: ['Vitality'] })
    expect(first.items?.find(it => it.ankama_id === HAT.ankama_id)?.forge_runes).toEqual([{ stat: 'Vitality', value: 100 }])
  })

  it('hides the transcendence choice while transcendence runes are off', () => {
    open()
    expect(screen.getByText('fg_trans_runes_pick')).toBeTruthy()
    fireEvent.click(screen.getByRole('checkbox', { name: 'optimizer_transcendence' }))
    expect(screen.queryByText('fg_trans_runes_pick')).toBeNull()
  })
})
