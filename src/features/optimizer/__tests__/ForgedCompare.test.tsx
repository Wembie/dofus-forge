// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import i18n from '@/test/i18n.ts'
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
  i18n.removeResourceBundle('es', 'translation')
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

/** The quality on the card of each candidate, picking them one by one through the dots, then back to the first. */
const pickedQualities = () => {
  const dots = screen.getAllByRole('radio')
  const out = dots.map(dot => { fireEvent.click(dot); return document.querySelector('.fg-result .fg-quality-toggle b')?.textContent })
  fireEvent.click(dots[0])
  return out
}

const recent = () => {
  const box = screen.getByRole('region', { name: /fg_recent_title/ })
  const toggle = within(box).getByRole('button', { name: /fg_recent_title/ })
  if (toggle.getAttribute('aria-expanded') === 'false') fireEvent.click(toggle)
  return box
}

describe('The Forger keeps its recent forges', () => {
  it('starts folded every time and shows how many runs it keeps', () => {
    openWith([MASTER, SECOND, THIRD])
    const box = screen.getByRole('region', { name: /fg_recent_title/ })
    const toggle = within(box).getByRole('button', { name: /fg_recent_title/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(toggle.textContent).toContain('1')
    expect(within(box).queryByRole('button', { name: 'fg_recent_open_run' })).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(within(box).getByRole('button', { name: 'fg_recent_open_run' })).toBeTruthy()
    cleanup()
    openWith([MASTER, SECOND, THIRD])
    const again = within(screen.getByRole('region', { name: /fg_recent_title/ })).getByRole('button', { name: /fg_recent_title/ })
    expect(again.getAttribute('aria-expanded')).toBe('false')
  })


  it('reopens a recent forge on its candidates without forging', () => {
    openWith([MASTER, SECOND, THIRD])
    expect(within(recent()).getByText('fg_recent_candidates')).toBeTruthy()
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(created.workers).toBe(0)
    expect(screen.getByRole('radiogroup')).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByRole('status').textContent).toContain('fg_recent_reopened')
    expect(screen.getAllByRole('radio')[0].getAttribute('aria-checked')).toBe('true')
  })

  it('shows only the pieces a candidate changes, and loads exactly the chosen one', () => {
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    const radios = screen.getAllByRole('radio')
    fireEvent.click(radios[2])
    expect(radios[2].getAttribute('aria-checked')).toBe('true')
    expect(radios[0].getAttribute('aria-checked')).toBe('false')
    // The swaps stay folded until asked for.
    expect(screen.queryByRole('region', { name: 'fg_swaps_title' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /fg_change_show/ }))
    const swaps = screen.getByRole('region', { name: 'fg_swaps_title' })
    const rows = within(swaps).getAllByRole('listitem')
    expect(rows.map(r => r.querySelector('.fg-swap-slot')?.textContent)).toEqual(['slot_hat', 'slot_amulet'])
    expect(rows[0].textContent).toContain('Item 1')
    expect(rows[0].textContent).toContain('Item 2')
    // Every piece stays on the card, the changed ones outlined, the others fully visible.
    expect(document.querySelectorAll('.fg-result .fg-piece')).toHaveLength(4)
    expect(document.querySelectorAll('.fg-result .fg-piece.is-diff')).toHaveLength(2)
    expect(document.querySelectorAll('.fg-result .fg-piece:not(.is-diff)')).toHaveLength(2)
    expect(document.querySelectorAll('.fg-result .fg-piece.is-same')).toHaveLength(0)
    fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
    expect(useBuildStore.getState().equipped).toMatchObject(THIRD.equipped)
    flushRecentForges()
    expect(readRecentForges()[0].ap).toBe(2)
  })

  it('loads the level and the kept pieces the forge was made with', () => {
    const kept = { hat: { runes: { Vitality: 40 }, name: 'Smith' }, belt: { runes: { AP: 1 } } }
    vi.stubGlobal('Worker', FakeWorker)
    useDataStore.setState({ equipment: ITEMS, sets: [] })
    // Since that forge the hat changed and the belt got other runes.
    useBuildStore.setState({ selectedClass: 'iop', level: 120, equipped: { hat: 2, belt: 6 }, runes: { hat: { AP: 1 }, belt: { MP: 1 } }, forjamagoNames: { hat: 'Other' } })
    writeRecentForges([snapshotForge({ results: [MASTER], config: { ...order(), lockedSlots: new Set<SlotId>(['hat', 'belt']) }, selectedClass: 'iop', level: 200, counted: [], kept })])
    flushRecentForges()
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(screen.getByRole('status').textContent).toContain('fg_recent_sets_level')
    fireEvent.mouseEnter(document.querySelector('.fg-result .fg-piece')!)
    expect([...document.body.querySelectorAll('.item-card .is-runes li')].map(li => li.textContent)).toEqual(['+40stat_vitality'])
    fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
    const build = useBuildStore.getState()
    expect(build.level).toBe(200)
    expect(build.equipped).toMatchObject(MASTER.equipped)
    expect(build.runes.hat).toEqual({ Vitality: 40 })
    expect(build.forjamagoNames.hat).toBe('Smith')
    // Still the same belt: the planner's magesmithy stays.
    expect(build.runes.belt).toEqual({ MP: 1 })
  })

  it('names the piece that cannot be worn, or the strict cap gone over, instead of blaming a minimum', () => {
    i18n.addResources('es', 'translation', {
      optimizer_condition_advice: '{{item}} asks for {{condition}}', optimizer_strict_cap_advice: '{{stat}} {{value}} over {{cap}}', stat_ap: 'AP',
    })
    const illegal = { ...MASTER, score: -1000001000, meetsRequired: false }
    const trophy = { ...item(7, 'dofus'), name: 'Minor Obstructor', conditions: [{ stat: 'AP', operator: '<', value: 13 }, { stat: 'Set bonus', operator: '<', value: 2, label: 'Bonus de sets' }] }
    const paired = ITEMS.map(i => ({ ...i, set_id: ({ 1: 5, 3: 5, 4: 6, 6: 6 } as Record<number, number>)[i.ankama_id] ?? null }))
    const note = (results: DracoBuildResult[], equipment: AppItem[]) => {
      openWith(results)
      act(() => useDataStore.setState({ equipment }))
      fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
      const text = document.querySelector('.fg-note')?.textContent
      const quality = document.querySelector('.fg-result .fg-quality-toggle b')?.textContent
      cleanup()
      return [text, quality]
    }
    expect(note([{ ...illegal, conditionsOk: false, equipped: { ...MASTER.equipped, dofus1: 7 } }], [...paired, trophy])).toEqual(['Minor Obstructor asks for Bonus de sets < 2', '—'])
    const strict = order()
    vi.stubGlobal('Worker', FakeWorker)
    writeRecentForges([snapshotForge({ results: [{ ...illegal, stats: { ...MASTER.stats, ap: 13 } }], config: { ...strict, stats: strict.stats.map(r => (r.stat === 'ap' ? { ...r, strictCap: true } : r)) }, selectedClass: 'iop', level: 200, counted: [] })])
    useDataStore.setState({ equipment: ITEMS, sets: [] })
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(document.querySelector('.fg-note')?.textContent).toBe('AP 13 over 12')
  })

  it('keeps candidates that differ only by a Dracorune, and marks the one that was loaded', () => {
    const converted = (to: 'air' | 'fire', score: number): DracoBuildResult => ({ ...candidate(MASTER.equipped, score, 12), dracorunes: { hat: { itemId: 1, rune: { kind: 'element', from: 'earth', to } } } })
    openWith([converted('air', 50), converted('fire', 40), SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(pickedQualities()).toEqual(['50', '40', '40', '30'])
    fireEvent.click(screen.getAllByRole('radio')[2])
    fireEvent.click(document.querySelector<HTMLButtonElement>('.fg-result .fg-load')!)
    expect(useBuildStore.getState().equipped).toMatchObject(SECOND.equipped)
    flushRecentForges()
    expect(readRecentForges()[0].ap).toBe(2)
  })

  it('moves the choice with the arrow keys on the numbered plates, like a radio group', () => {
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(screen.getByRole('radiogroup', { name: 'fg_pager_label' })).toBeTruthy()
    const radios = screen.getAllByRole('radio')
    expect(radios.map(r => r.textContent)).toEqual(['1', '2', '3'])
    expect(radios.map(r => r.tabIndex)).toEqual([0, -1, -1])
    expect(radios[0].getAttribute('aria-label')).toBe('fg_pager_dot')
    fireEvent.keyDown(radios[0], { key: 'ArrowRight' })
    expect(radios[1].getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios[1])
    expect(radios.map(r => r.tabIndex)).toEqual([-1, 0, -1])
    fireEvent.keyDown(radios[1], { key: 'End' })
    expect(radios[2].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[2], { key: 'ArrowRight' })
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[0], { key: 'ArrowLeft' })
    expect(radios[2].getAttribute('aria-checked')).toBe('true')
    fireEvent.keyDown(radios[2], { key: 'Home' })
    expect(radios[0].getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios[0])
  })

  it('picks a candidate by its number, says where you are and slides the card in from that side', () => {
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    const name = () => document.querySelector('.fg-pager-name')?.textContent
    const card = () => document.querySelector('.fg-pick-card')!
    const radios = screen.getAllByRole('radio')
    expect(name()).toBe('fg_pager_best')
    expect(card().className).toBe('fg-pick-card')
    fireEvent.click(radios[2])
    expect(radios.map(r => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true'])
    expect(name()).toBe('fg_pager_of')
    expect(card().classList.contains('is-from-right')).toBe(true)
    expect(document.querySelector('.fg-result .fg-quality-toggle b')?.textContent).toBe('30')
    fireEvent.click(radios[1])
    expect(card().classList.contains('is-from-left')).toBe(true)
    expect(document.querySelector('.fg-result .fg-quality-toggle b')?.textContent).toBe('40')
  })

  it('crowns the first candidate: a crown on its plate only, and a masterpiece card', () => {
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    const radios = screen.getAllByRole('radio')
    expect(document.querySelectorAll('.fg-plate .fg-crown')).toHaveLength(1)
    expect(radios[0].querySelector('.fg-crown')).not.toBeNull()
    const head = () => document.querySelector('.fg-result-head.is-hero')!
    expect(document.querySelector('.fg-result')!.classList.contains('is-masterpiece')).toBe(true)
    expect(head().querySelector('strong')?.textContent).toBe('optimizer_masterpiece')
    expect(head().querySelector('.fg-crown')).not.toBeNull()
    expect(head().textContent).toContain('fg_change_best')
    fireEvent.click(radios[1])
    expect(document.querySelector('.fg-result')!.classList.contains('is-masterpiece')).toBe(false)
    expect(head().querySelector('strong')?.textContent).toBe('fg_pager_option')
    expect(head().querySelector('.fg-crown')).toBeNull()
    expect(head().textContent).not.toContain('fg_change_best')
  })

  it('says above a runner-up how many pieces it changes and the quality it gives up, the best gets a quiet line', () => {
    i18n.addResources('es', 'translation', {
      fg_change_pieces_one: 'Changes {{count}} piece from the best',
      fg_change_pieces_other: 'Changes {{count}} pieces from the best',
      fg_gap_less: '{{n}} less {{what}}',
      fg_gap_quality: 'quality',
      fg_change_best: 'The best build',
    })
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(document.querySelector('.fg-change')).toBeNull()
    expect(document.querySelector('.fg-result-name small')?.textContent).toBe('The best build')
    expect(screen.queryByRole('button', { name: /fg_change_show/ })).toBeNull()
    fireEvent.click(screen.getAllByRole('radio')[1])
    expect(document.querySelector('.fg-change > span')?.textContent).toBe('Changes 1 piece from the best · 10 less quality')
    fireEvent.click(screen.getAllByRole('radio')[2])
    expect(document.querySelector('.fg-change > span')?.textContent).toBe('Changes 2 pieces from the best · 20 less quality')
    // Collapsed by default, on every candidate.
    const toggle = screen.getByRole('button', { name: /fg_change_show/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('region', { name: 'fg_swaps_title' })).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBe(screen.getByRole('region', { name: 'fg_swaps_title' }))
    fireEvent.click(screen.getAllByRole('radio')[1])
    expect(screen.queryByRole('region', { name: 'fg_swaps_title' })).toBeNull()
  })

  it('shows a single candidate as just its card, without a pager', () => {
    openWith([MASTER])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(document.querySelector('.fg-pick .fg-result')).not.toBeNull()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.queryByRole('button', { name: 'fg_pager_next' })).toBeNull()
    expect(document.querySelector('.fg-change')).toBeNull()
    expect(document.querySelector('.fg-result.is-masterpiece')).not.toBeNull()
  })

  it('deletes a recent forge, offering a short undo before the box goes away', () => {
    vi.useFakeTimers()
    try {
      openWith([MASTER, SECOND])
      fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_remove' }))
      flushRecentForges()
      expect(readRecentForges()).toEqual([])
      expect(within(recent()).getByRole('status').textContent).toContain('fg_recent_removed')
      act(() => { vi.advanceTimersByTime(5100) })
      expect(screen.queryByRole('region', { name: /fg_recent_title/ })).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('puts a deleted forge back in its place with undo', () => {
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: ITEMS, sets: [] })
    const older = snapshotForge({ results: [SECOND], config: order(), selectedClass: 'iop', level: 200, counted: [], now: Date.UTC(2026, 11, 19) })
    const newer = snapshotForge({ results: [MASTER], config: order(), selectedClass: 'iop', level: 200, counted: [], now: Date.UTC(2026, 11, 20) })
    writeRecentForges([newer, older])
    flushRecentForges()
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(within(recent()).getAllByRole('button', { name: 'fg_recent_remove' })[0])
    expect(within(recent()).getAllByRole('button', { name: 'fg_recent_open_run' })).toHaveLength(1)
    fireEvent.click(within(recent()).getByRole('button', { name: /fg_recent_undo/ }))
    expect(within(recent()).queryByRole('status')).toBeNull()
    flushRecentForges()
    expect(readRecentForges().map(f => f.id)).toEqual([newer.id, older.id])
  })

  it('features the latest forge as a card with its pieces, quality and goals, the older ones compact', () => {
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: ITEMS, sets: [] })
    const older = snapshotForge({ results: [SECOND], config: order(), selectedClass: 'iop', level: 200, counted: [], now: Date.now() - 3 * 86_400_000 })
    const newer = snapshotForge({ results: [MASTER, SECOND], config: order(), selectedClass: 'iop', level: 200, counted: [], now: Date.now() - 2 * 3_600_000 })
    writeRecentForges([newer, older])
    flushRecentForges()
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    const items = recent().querySelectorAll('.fg-recent-item')
    expect(items).toHaveLength(2)
    expect(items[0].classList.contains('is-featured')).toBe(true)
    expect(items[1].classList.contains('is-featured')).toBe(false)
    expect(items[0].textContent).toContain('fg_recent_latest')
    // The whole card is the one button that opens it; delete is its own button beside it.
    const open = within(items[0] as HTMLElement).getByRole('button', { name: 'fg_recent_open_run' })
    expect(open.querySelectorAll('.fg-recent-strip .fg-item-art')).toHaveLength(4)
    expect(open.querySelector('.fg-recent-score b')?.textContent).toBe('50')
    expect(open.querySelector('.fg-recent-chip img')?.getAttribute('src')).toContain('ap')
    // Relative time on screen, the exact date in the tooltip.
    const time = open.querySelector('time')!
    expect(time.textContent).toMatch(/2/)
    expect(open.getAttribute('title')).toContain(String(new Date(newer.at).getFullYear()))
    expect(time.getAttribute('dateTime')).toBe(new Date(newer.at).toISOString())
  })

  it('reopens an old saved forge without the effort fields, hiding what it never kept', () => {
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: ITEMS, sets: [] })
    const entry = snapshotForge({ results: [MASTER, SECOND], config: order(), selectedClass: 'iop', level: 200, counted: [], now: Date.UTC(2026, 11, 20) })
    expect('t' in entry || 'n' in entry).toBe(false)
    writeRecentForges([entry])
    flushRecentForges()
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    const hero = screen.getByRole('region', { name: 'optimizer_forged_title' })
    expect(hero.querySelector('dl')).toBeNull()
    expect(hero.querySelector('.fg-hero-effort')).toBeNull()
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
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(created.workers).toBe(before)
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    expect(document.querySelector('.fg-pager-name')?.textContent).toContain('fg_cand_applied')
    expect(screen.getAllByRole('radio')[0].getAttribute('aria-label')).toContain('fg_cand_applied')
    expect(screen.getAllByRole('radio')[1].getAttribute('aria-label')).not.toContain('fg_cand_applied')
  })

  it('shows the candidates the player asked for, one at a time', () => {
    localStorage.setItem('dofus-forge-candidates', '10')
    openWith(ELEVEN)
    flushRecentForges()
    expect(readRecentForges()[0].c).toHaveLength(11) // a stored run keeps up to twenty
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(screen.getAllByRole('radio')).toHaveLength(10)
    expect(document.querySelectorAll('.fg-result')).toHaveLength(1)
    expect(pickedQualities()).toEqual(['50', '47', '44', '41', '38', '35', '32', '29', '26', '23'])
  })

  it('moves across all ten with the keyboard, and loads the tenth with its swaps', () => {
    localStorage.setItem('dofus-forge-candidates', '10')
    openWith(ELEVEN)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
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
    fireEvent.click(screen.getByRole('button', { name: /fg_change_show/ }))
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

  it('keeps the plates small and wrapping when there are many candidates', () => {
    localStorage.setItem('dofus-forge-candidates', '20')
    openWith(ELEVEN)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    const group = screen.getByRole('radiogroup', { name: 'fg_pager_label' })
    expect(within(group).getAllByRole('radio')).toHaveLength(11)
    expect(group.classList.contains('is-many')).toBe(true)
    const forgeCss = readFileSync(join(__dirname, '..', 'forge.css'), 'utf8').replace(/\r\n/g, '\n')
    expect(forgeCss).toMatch(/\.fg-plates \{[^}]*flex-wrap: wrap/)
    expect(forgeCss).not.toMatch(/\.fg-cand/)
  })

  it('leads the card with its quality and goals, the summary keeps only the effort as one quiet line', () => {
    vi.stubGlobal('Worker', FakeWorker)
    useBuildStore.setState({ selectedClass: 'iop', equipped: {} })
    useDataStore.setState({ equipment: ITEMS, sets: [] })
    writeRecentForges([snapshotForge({ results: [MASTER, SECOND, THIRD], config: order(), selectedClass: 'iop', level: 200, counted: [], now: Date.UTC(2026, 11, 20), seconds: 83, tried: 12_400 })])
    flushRecentForges()
    render(<MemoryRouter><OptimizerModal open onClose={() => {}} /></MemoryRouter>)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    const hero = screen.getByRole('region', { name: 'optimizer_forged_title' })
    expect(hero.querySelector('dl')).toBeNull()
    expect(hero.querySelector('.fg-hero-effort')?.textContent).toMatch(/1.*23.*fg_hero_tried/)
    expect(within(hero).getByRole('status').textContent).toContain('fg_recent_reopened')
    const score = document.querySelector('.fg-result-head.is-hero .fg-result-score')!
    expect(score.querySelector('.fg-quality b')?.textContent).toBe('50')
    expect(score.querySelector('.fg-goal-status')?.textContent).toContain('forger_goals_met')
    // No per-goal gaps against the best compete with it.
    fireEvent.click(screen.getAllByRole('radio')[1])
    expect(document.querySelector('.fg-result .fg-delta')).toBeNull()
  })

  it('keeps one primary action, "Load this build", and the ways to go on as a secondary group', () => {
    openWith([MASTER, SECOND, THIRD])
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    const primaries = [...document.querySelectorAll('.fg-forged button.primary')]
    expect(primaries).toHaveLength(1)
    expect(primaries[0].classList.contains('fg-load')).toBe(true)
    const more = screen.getByRole('group', { name: 'fg_hero_actions' })
    expect(within(more).getAllByRole('button').map(b => b.textContent?.trim())).toEqual(['optimizer_reforge', 'optimizer_forge_again', 'optimizer_adjust_order'])
    expect(more.querySelector('.primary')).toBeNull()
  })


  it('shows five candidates by default, as many as the player picks, and only the masterpiece with one', () => {
    openWith(ELEVEN)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(screen.getAllByRole('radio')).toHaveLength(5)
    fireEvent.click(screen.getByRole('button', { name: /optimizer_adjust_order/ }))
    const choices = within(screen.getByRole('radiogroup', { name: 'fg_candidates_count' })).getAllByRole('radio')
    expect(choices.map(c => c.textContent)).toEqual(['1', '3', '5', '10', '20'])
    expect(choices.find(c => c.getAttribute('aria-checked') === 'true')?.textContent).toBe('5')
    fireEvent.click(choices[0])
    expect(localStorage.getItem('dofus-forge-candidates')).toBe('1')
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(document.querySelector('.fg-pick .fg-result')).not.toBeNull()
  })

  it('reads a stored candidate count back as the nearest choice', () => {
    localStorage.setItem('dofus-forge-candidates', '9')
    openWith(ELEVEN)
    fireEvent.click(within(recent()).getByRole('button', { name: 'fg_recent_open_run' }))
    expect(screen.getAllByRole('radio')).toHaveLength(10)
  })
})
