// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import type { AppItem } from '@/data/loaders.ts'
import { emptyStatBlock } from '@/engine/stats.ts'
import type { AllocatedCharacteristics, ScrolledCharacteristics } from '@/engine/types.ts'
import { OptimizerModal } from '../OptimizerModal.tsx'
import { activatedReq, makeDefaultConfig, persistConfig } from '../forgeConfig.ts'
import { useForgePicks } from '../forgePicks.ts'
import { flushRecentForges, readRecentForges, snapshotForge, writeRecentForges } from '../recentForges.ts'
import type { DracoBuildResult } from '../dracoCatalog.ts'
import { useBuildStore, type SlotId } from '@/store/buildStore.ts'
import { useDataStore } from '@/store/dataStore.ts'

vi.mock('@/features/builds/api.ts', () => ({
  startForgeRun: vi.fn().mockResolvedValue(null),
  finishForgeRun: vi.fn().mockResolvedValue(undefined),
}))

const created = { workers: 0 }
class FakeWorker {
  onmessage: ((event: MessageEvent) => void) | null = null
  constructor() { created.workers++; workers.push(this) }
  postMessage() {}
  terminate() {}
}
const workers: FakeWorker[] = []

afterEach(() => {
  cleanup()
  flushRecentForges()
  localStorage.clear()
  useBuildStore.getState().reset()
  useDataStore.setState({ equipment: null, sets: null })
  useForgePicks.setState({ required: [], banned: [] })
  vi.unstubAllGlobals()
  created.workers = 0
  workers.length = 0
})

const item = (id: number, slot: string) => ({ ankama_id: id, name: `Item ${id}`, level: 200, type: 'Misc', slot, effects: [], set_id: null, image_url: null }) as unknown as AppItem
const ITEMS = [item(1, 'hat'), item(2, 'hat'), item(3, 'cape'), item(4, 'amulet'), item(5, 'amulet'), item(6, 'belt'), ...Array.from({ length: 11 }, (_, i) => item(100 + i, 'boots'))]
const ALLOC = { vitality: 0, wisdom: 0, strength: 0, intelligence: 0, chance: 0, agility: 0 } as AllocatedCharacteristics
const SCROLL = { vitality: false, wisdom: false, strength: false, intelligence: false, chance: false, agility: false } as ScrolledCharacteristics

const candidate = (equipped: Partial<Record<SlotId, number>>, score: number, ap: number): DracoBuildResult => ({
  equipped, stats: { ...emptyStatBlock(), ap }, score, meetsRequired: true, conditionsOk: true, allocated: ALLOC, scrolled: SCROLL,
  exo: {}, runes: {}, requirementsMet: 1, requirementsTotal: 1,
})
const MASTER = candidate({ hat: 1, cape: 3, amulet: 4, belt: 6 }, 50, 12)
const SECOND = candidate({ hat: 1, cape: 3, amulet: 5, belt: 6 }, 40, 11)
const THIRD = candidate({ hat: 2, cape: 3, amulet: 5, belt: 6 }, 30, 11)
// The masterpiece and ten runners-up, each with other boots (quality 50, 47, 44...).
const ELEVEN = [MASTER, ...Array.from({ length: 10 }, (_, i) => candidate({ ...MASTER.equipped, boots: 101 + i }, 47 - i * 3, 11))]

function order() {
  const c = makeDefaultConfig()
  return { ...c, dracorunes: false, intensity: 'quick' as const, stats: c.stats.map(r => (r.stat === 'ap' ? activatedReq('ap') : r)) }
}

/** A stored recent forge, a character of its class and the catalog, then the Forger open on the order. */
function openWith(results: DracoBuildResult[]) {
  vi.stubGlobal('Worker', FakeWorker)
  useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
  useDataStore.setState({ equipment: ITEMS, sets: [] })
  writeRecentForges([snapshotForge({ results, config: order(), selectedClass: 'iop', level: 200, counted: [], now: Date.UTC(2026, 11, 20, 14, 30) })])
  flushRecentForges()
  return render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
}

const recent = () => screen.getByRole('region', { name: /fg_recent_title/ })

describe('The Forger keeps its recent forges', () => {
  it('reopens a recent forge on its candidates without forging', () => {
    openWith([MASTER, SECOND, THIRD])
    expect(within(recent()).getByText('fg_recent_candidates')).toBeTruthy()
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open' }))
    expect(created.workers).toBe(0)
    expect(screen.getByRole('radiogroup')).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByRole('status').textContent).toContain('fg_recent_reopened')
    expect(screen.getAllByRole('radio')[0].getAttribute('aria-checked')).toBe('true')
  })

  it('shows only the pieces a candidate changes, and loads exactly the chosen one', () => {
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open' }))
    const radios = screen.getAllByRole('radio')
    expect(radios[1].textContent).toContain('fg_cand_diff')
    fireEvent.click(radios[2])
    expect(radios[2].getAttribute('aria-checked')).toBe('true')
    expect(radios[0].getAttribute('aria-checked')).toBe('false')
    const swaps = screen.getByRole('region', { name: 'fg_swaps_title' })
    const rows = within(swaps).getAllByRole('listitem')
    expect(rows.map(r => r.querySelector('.fg-swap-slot')?.textContent)).toEqual(['slot_hat', 'slot_amulet'])
    expect(rows[0].textContent).toContain('Item 1')
    expect(rows[0].textContent).toContain('Item 2')
    // Every piece stays on the card, the changed ones highlighted.
    expect(document.querySelectorAll('.fg-result .fg-piece')).toHaveLength(4)
    expect(document.querySelectorAll('.fg-result .fg-piece.is-diff')).toHaveLength(2)
    // Unchanged pieces stay fully visible: the swap list above already names what changed.
    expect(document.querySelectorAll('.fg-result .fg-piece:not(.is-diff)')).toHaveLength(2)
    expect(document.querySelectorAll('.fg-result .fg-piece.is-same')).toHaveLength(0)
    fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
    expect(useBuildStore.getState().equipped).toMatchObject(THIRD.equipped)
    flushRecentForges()
    expect(readRecentForges()[0].ap).toBe(2)
  })

  it('moves the choice with the arrow keys, like a radio group', () => {
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open' }))
    const radios = screen.getAllByRole('radio')
    expect(radios.map(r => r.tabIndex)).toEqual([0, -1, -1])
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' })
    expect(radios[1].getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios[1])
    fireEvent.keyDown(radios[1], { key: 'End' })
    expect(radios[2].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[2], { key: 'ArrowDown' })
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
  })

  it('reads a single candidate in one centered column, without a list to pick from', () => {
    openWith([MASTER])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open' }))
    expect(document.querySelector('.fg-forged-single .fg-result')).not.toBeNull()
    expect(screen.queryByRole('radiogroup')).toBeNull()
  })

  it('deletes a recent forge', () => {
    openWith([MASTER, SECOND])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_remove' }))
    expect(screen.queryByRole('region', { name: /fg_recent_title/ })).toBeNull()
    flushRecentForges()
    expect(readRecentForges()).toEqual([])
  })

  it('hides recent forges of another class', () => {
    openWith([MASTER])
    cleanup()
    useBuildStore.setState({ selectedClass: 'cra' })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    expect(screen.queryByRole('region', { name: /fg_recent_title/ })).toBeNull()
  })

  it('saves a finished forge, and after loading a candidate the next visit can go back to them', () => {
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: ITEMS, sets: [] })
    persistConfig(order())
    const { unmount } = render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_light_forge/ }))
    const send = (data: unknown) => act(() => { workers.forEach(w => w.onmessage?.({ data } as MessageEvent)) })
    send({ type: 'ready' })
    send({ type: 'report', report: { generation: 1, evaluations: 1, bestScore: 50, results: [MASTER, SECOND] } })
    fireEvent.click(screen.getByRole('button', { name: /optimizer_temper_now/ }))
    send({ type: 'tempered', report: { generation: 1, evaluations: 1, bestScore: 50, results: [MASTER, SECOND] } })
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
    unmount()
    // Reopened before the idle write: the pending list answers.
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    expect(within(recent()).getByText(/fg_recent_applied/)).toBeTruthy()
    const before = created.workers
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open' }))
    expect(created.workers).toBe(before)
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    expect(screen.getAllByRole('radio')[0].textContent).toContain('fg_cand_applied')
  })

  it('offers up to ten candidates, each with its quality gap to the masterpiece', () => {
    openWith(ELEVEN)
    flushRecentForges()
    expect(readRecentForges()[0].c).toHaveLength(10) // a recent forge keeps ten
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open' }))
    const radios = screen.getAllByRole('radio')
    expect(radios).toHaveLength(10)
    expect([...document.querySelectorAll('.fg-cand-quality b')].map(b => b.textContent)).toEqual(['50', '47', '44', '41', '38', '35', '32', '29', '26', '23'])
    // The masterpiece shows no gap; the others theirs, signed.
    expect(radios[0].querySelector('.fg-cand-delta')).toBeNull()
    expect(radios[1].querySelector('.fg-cand-delta [aria-hidden]')?.textContent).toBe('-3')
    expect(radios[9].querySelector('.fg-cand-delta [aria-hidden]')?.textContent).toBe('-27')
    expect(radios[9].textContent).toContain('fg_cand_delta')
    expect(radios[9].textContent).toContain('fg_cand_diff')
  })

  it('moves across all ten with the keyboard, and loads the tenth with its swaps', () => {
    openWith(ELEVEN)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open' }))
    const radios = screen.getAllByRole('radio')
    expect(radios.filter(r => r.tabIndex === 0)).toHaveLength(1)
    fireEvent.keyDown(radios[0], { key: 'End' })
    expect(radios[9].getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios[9])
    expect(radios.map(r => r.tabIndex)).toEqual([-1, -1, -1, -1, -1, -1, -1, -1, -1, 0])
    fireEvent.keyDown(radios[9], { key: 'ArrowRight' })
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[0], { key: 'ArrowLeft' })
    expect(radios[9].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[9], { key: 'Home' })
    expect(document.activeElement).toBe(radios[0])
    fireEvent.click(radios[9])
    const swaps = screen.getByRole('region', { name: 'fg_swaps_title' })
    const rows = within(swaps).getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(rows[0].querySelector('.fg-swap-slot')?.textContent).toBe('slot_boots')
    expect(rows[0].textContent).toContain('Item 109')
    fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
    expect(useBuildStore.getState().equipped).toMatchObject(ELEVEN[9].equipped)
    flushRecentForges()
    expect(readRecentForges()[0].ap).toBe(9)
  })

  it('lays ten candidates out as a scrolling column when wide and a snapping strip when narrow', () => {
    const forgeCss = readFileSync(join(__dirname, '..', 'forge.css'), 'utf8').replace(/\r\n/g, '\n')
    const wide = forgeCss.slice(forgeCss.indexOf('@container fg-forged (min-width: 820px)'))
    const list = (css: string) => css.slice(css.indexOf('.fg-cand-list {'), css.indexOf('}', css.indexOf('.fg-cand-list {')))
    expect(list(forgeCss)).toMatch(/overflow-x: auto/)
    expect(list(forgeCss)).toMatch(/scroll-snap-type: x mandatory/)
    expect(forgeCss).toMatch(/\.fg-cand \{[^}]*scroll-snap-align: start/)
    expect(forgeCss).toMatch(/\.fg-cand \{[^}]*min-height: 64px/)
    expect(wide).toMatch(/\.fg-compare-list \{[^}]*position: sticky[^}]*max-height: calc\(100dvh - \d+px\)/)
    expect(list(wide)).toMatch(/overflow-y: auto/)
    expect(list(wide)).toMatch(/scroll-snap-type: none/)
  })
})
