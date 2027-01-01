// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import type { AppItem } from '@/data/loaders.ts'
import { DOFUS_GAME_VERSION } from '@/data/gameVersion.ts'
import { emptyStatBlock } from '@/engine/stats.ts'
import type { AllocatedCharacteristics, ScrolledCharacteristics } from '@/engine/types.ts'
import { ALL_SLOTS } from '@/store/buildStore.ts'
import { activatedReq, makeDefaultConfig } from '../forgeConfig.ts'
import type { DracoBuildResult } from '../dracoCatalog.ts'
import { diffCandidate, dracoruneLabel } from '../forgeCompare.ts'
import {
  RECENT_CANDIDATES, RECENT_KEY, RECENT_RUNS, flushRecentForges, readRecentForges, recentEffort, recentGoals, relativeAge, restoreForge, snapshotForge, withForge, writeRecentForges,
  type RecentForge,
} from '../recentForges.ts'

afterEach(() => {
  flushRecentForges()
  localStorage.clear()
})

const item = (id: number, slot: string) => ({ ankama_id: id, name: `Item ${id}`, level: 200, type: 'Misc', slot, effects: [], set_id: null, image_url: null }) as unknown as AppItem
const ITEMS = [item(1, 'hat'), item(2, 'cape'), item(3, 'ring'), item(4, 'ring'), item(5, 'ring'), item(6, 'amulet'), item(7, 'dofus'), item(8, 'dofus')]
const BY_ID = new Map(ITEMS.map(i => [i.ankama_id, i]))
const ALLOC = { vitality: 100, wisdom: 0, strength: 300, intelligence: 0, chance: 0, agility: 0 } as AllocatedCharacteristics
const SCROLL = { vitality: true, wisdom: true, strength: true, intelligence: true, chance: true, agility: true } as ScrolledCharacteristics

function result(over: Partial<DracoBuildResult> = {}): DracoBuildResult {
  const stats = { ...emptyStatBlock(), ap: 11, mp: 6, strength: 1200, power: 150, unknownStats: { 'Odd line': 3 }, pointsBudget: 995, pointsSpent: 990 }
  return {
    equipped: { hat: 1, cape: 2, ring1: 3, ring2: 4, dofus1: 7 },
    stats, score: 420, meetsRequired: true, conditionsOk: true, allocated: ALLOC, scrolled: SCROLL,
    exo: { hat: 'ap' }, runes: { cape: { stat: 'Strength', value: 10 } }, requirementsMet: 2, requirementsTotal: 2,
    petBonus: { id: 'final', value: 2 },
    ...over,
  }
}

const config = () => {
  const c = makeDefaultConfig()
  return { ...c, lockedSlots: new Set(['amulet'] as const), stats: c.stats.map(r => (r.stat === 'ap' || r.stat === 'strength' ? activatedReq(r.stat) : r)) }
}

const snap = (now: number, results = [result()]) => snapshotForge({ results, config: config(), selectedClass: 'iop', level: 200, counted: [6], now })

describe('recent forges', () => {
  it('stores ids and numbers only, and reads back results the cards and loading accept', () => {
    const forged = [result(), result({ score: 300, equipped: { hat: 1, cape: 2, ring1: 5, ring2: 4 }, dracorunes: { hat: { itemId: 1, rune: { kind: 'ebony' } } } })]
    writeRecentForges([snap(1000, forged)])
    flushRecentForges()
    const raw = localStorage.getItem(RECENT_KEY)!
    expect(raw).not.toContain('Item 1') // never item objects
    const [entry] = readRecentForges()
    expect(entry.gv).toBe(DOFUS_GAME_VERSION)
    expect(recentGoals(entry).sort()).toEqual(['ap', 'strength'])
    const restored = restoreForge(entry, BY_ID)!
    expect(restored.results).toHaveLength(2)
    const [first, second] = restored.results
    expect(first.equipped).toEqual(forged[0].equipped)
    expect(first.stats).toEqual(forged[0].stats)
    expect(first.stats.prospecting).toBe(100) // template defaults survive the compaction
    expect(first.exo).toEqual({ hat: 'ap' })
    expect(first.runes).toEqual({ cape: { stat: 'Strength', value: 10 } })
    expect(first.petBonus).toEqual({ id: 'final', value: 2 })
    expect(first.allocated).toEqual(ALLOC)
    expect(second.dracorunes).toEqual({ hat: { itemId: 1, rune: { kind: 'ebony' } } })
    expect(restored.config.lockedSlots).toEqual(new Set(['amulet']))
    expect(restored.config.stats.find(r => r.stat === 'ap')).toEqual(activatedReq('ap'))
    expect([...restored.counted]).toEqual([6])
  })

  it('reopens a forge with the runes its order let the search use', () => {
    const order = { ...config(), dracoruneKinds: ['fire' as const], transcendenceRunes: ['Vitality', 'Strength'] }
    writeRecentForges([snapshotForge({ results: [result()], config: order, selectedClass: 'iop', level: 200, counted: [], now: 5 })])
    flushRecentForges()
    const restored = restoreForge(readRecentForges()[0], BY_ID)!
    expect(restored.config.dracoruneKinds).toEqual(['fire'])
    expect(restored.config.transcendenceRunes).toEqual(['Vitality', 'Strength'])
  })

  // Twenty candidates per run, three runs: the whole list stays far below the
  // ~5 MB localStorage quota (and the quota fallback below still applies).
  it('weighs a few KB per run of twenty candidates', () => {
    const ten = Array.from({ length: RECENT_CANDIDATES }, (_, i) => result({ score: 400 - i }))
    expect(RECENT_CANDIDATES).toBe(20)
    writeRecentForges([snap(1, ten)])
    flushRecentForges()
    expect(readRecentForges()[0].c).toHaveLength(20)
    const bytes = new TextEncoder().encode(localStorage.getItem(RECENT_KEY)!).length
    expect(bytes).toBeLessThan(20_000)
  })

  it('keeps a worst-case run (every slot, stat, exo, rune and goal) under 120 KB', () => {
    const stats = Object.fromEntries(Object.entries(emptyStatBlock()).map(([k, v], i) => [k, typeof v === 'number' ? 10_000 + i : v]))
    const heavy = (i: number) => result({
      score: 123_456.789 - i,
      equipped: Object.fromEntries(ALL_SLOTS.map((s, n) => [s, 30_000 + n * 7 + i])),
      stats: { ...stats, unknownStats: { 'Odd line one': 3, 'Odd line two': 4 }, caps: { ap: 12, mp: 6, range: 6, summons: 8 } } as unknown as DracoBuildResult['stats'],
      exo: Object.fromEntries(ALL_SLOTS.map(s => [s, 'range'])),
      runes: Object.fromEntries(ALL_SLOTS.map(s => [s, { stat: 'Neutral Damage', value: 10, exotic: true }])),
      dracorunes: Object.fromEntries(ALL_SLOTS.slice(0, 8).map((s, n) => [s, { itemId: 30_000 + n * 7 + i, rune: { kind: 'element' as const, from: 'earth' as const, to: 'fire' as const } }])),
    })
    const c = makeDefaultConfig()
    const worst = snapshotForge({
      results: Array.from({ length: RECENT_CANDIDATES }, (_, i) => heavy(i)),
      config: { ...c, stats: c.stats.map(r => activatedReq(r.stat)) },
      selectedClass: 'iop', level: 200, counted: ALL_SLOTS.map((_, n) => 30_000 + n), now: 1,
    })
    writeRecentForges([worst])
    flushRecentForges()
    const bytes = new TextEncoder().encode(localStorage.getItem(RECENT_KEY)!).length
    // ~92 KB at twenty candidates: three such runs stay near 280 KB of the ~5 MB quota.
    expect(bytes).toBeLessThan(120_000)
  })

  it('keeps the last three runs, newest first', () => {
    let list: RecentForge[] = []
    for (let i = 0; i < 7; i++) list = withForge(list, snap(i, [result({ score: i })]))
    expect(list.map(f => f.at)).toEqual([6, 5, 4])
    writeRecentForges(list)
    flushRecentForges()
    expect(readRecentForges()).toHaveLength(RECENT_RUNS)
  })

  it('keeps a run with other casts in the combo apart', () => {
    const order = (casts?: Record<string, number>) => ({ ...config(), damage: { on: true, hit: 'expected' as const, spells: [1, 2], ...(casts ? { casts } : {}) } })
    const run = (now: number, casts?: Record<string, number>) => snapshotForge({ results: [result()], config: order(casts), selectedClass: 'iop', level: 200, counted: [6], now })
    let list = withForge([], run(1))
    list = withForge(list, run(2, { 1: 2 }))
    expect(list).toHaveLength(2)
    list = withForge(list, run(3, { 1: 2 }))
    expect(list).toHaveLength(2)
    expect(list[0].rp).toBe(2)
  })

  it('folds a repeat of the same order and candidates into one run', () => {
    let list = withForge([], { ...snap(1), ap: 0 })
    list = withForge(list, snap(2, [result({ score: 7 })]))
    list = withForge(list, snap(3))
    expect(list.map(f => f.at)).toEqual([3, 2])
    expect(list[0].rp).toBe(2)
    expect(list[0].ap).toBe(0)
    list = withForge(list, snap(4))
    expect(list[0].rp).toBe(3)
    expect(list).toHaveLength(2)
    expect(list[1].rp).toBeUndefined()
  })

  it('keeps runs apart when the order changed even if the pieces did not', () => {
    const other = snapshotForge({ results: [result()], config: config(), selectedClass: 'iop', level: 199, counted: [6], now: 2 })
    expect(withForge([snap(1)], other)).toHaveLength(2)
  })

  it('collapses copies saved before repeats were folded, keeping the newest', () => {
    localStorage.setItem(RECENT_KEY, JSON.stringify([snap(5), snap(4, [result({ score: 9 })]), snap(3), snap(2)]))
    const list = readRecentForges()
    expect(list.map(f => [f.at, f.rp])).toEqual([[5, 3], [4, undefined]])
  })

  it('reads the pending list before the idle write lands', () => {
    writeRecentForges([snap(5)])
    expect(localStorage.getItem(RECENT_KEY)).toBeNull()
    expect(readRecentForges().map(f => f.at)).toEqual([5])
  })

  it('ignores corrupt storage and malformed entries', () => {
    localStorage.setItem(RECENT_KEY, '{not json')
    expect(readRecentForges()).toEqual([])
    localStorage.setItem(RECENT_KEY, JSON.stringify({ a: 1 }))
    expect(readRecentForges()).toEqual([])
    localStorage.setItem(RECENT_KEY, JSON.stringify([snap(2), { v: 1, id: 'x', c: [{ e: 'nope' }] }, null]))
    expect(readRecentForges().map(f => f.at)).toEqual([2])
  })

  it('drops a forge from another game version or with a piece no longer in the catalog', () => {
    localStorage.setItem(RECENT_KEY, JSON.stringify([{ ...snap(3), gv: 'other' }, snap(4)]))
    const list = readRecentForges()
    expect(list.map(f => f.at)).toEqual([4])
    expect(restoreForge({ ...list[0], gv: 'other' }, BY_ID)).toBeNull()
    const missing = new Map(BY_ID)
    missing.delete(3)
    expect(restoreForge(list[0], missing)).toBeNull()
  })

  it('survives a full storage by keeping fewer runs', () => {
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === RECENT_KEY && JSON.parse(value).length > 2) throw new DOMException('full', 'QuotaExceededError')
      setItem.call(this, key, value)
    }
    try {
      writeRecentForges([snap(3, [result({ score: 3 })]), snap(2, [result({ score: 2 })]), snap(1, [result({ score: 1 })])])
      flushRecentForges()
    } finally {
      Storage.prototype.setItem = setItem
    }
    expect(readRecentForges().map(f => f.at)).toEqual([3, 2])
  })
})

describe('comparing a candidate with the masterpiece', () => {
  it('names a Dracorune with its conversion, and ebony by its name alone', () => {
    const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}(${Object.values(o).join(',')})` : key)
    expect(dracoruneLabel(t, { kind: 'element', from: 'earth', to: 'air' })).toBe('fg_swap_draco_convert(beta_draco_air,elem_earth,elem_air)')
    expect(dracoruneLabel(t, { kind: 'ivory', from: 'neutral', to: 'fire' })).toBe('fg_swap_draco_convert(beta_draco_ivory,elem_neutral,elem_fire)')
    expect(dracoruneLabel(t, { kind: 'ebony' })).toBe('beta_draco_ebony')
  })

  it('treats rings and Dofus as interchangeable slots', () => {
    const base = result()
    const swapped = result({ equipped: { hat: 1, cape: 2, ring1: 4, ring2: 3, dofus2: 7 } })
    expect(diffCandidate(base, swapped).swaps).toEqual([])
  })

  it('counts the same item with another exo, rune or Dracorune as another piece', () => {
    const base = result()
    expect(diffCandidate(base, result({ exo: { hat: 'mp' } })).swaps).toEqual([{ slot: 'hat', fromSlot: 'hat', from: 1, to: 1 }])
    expect([...diffCandidate(base, result({ runes: {} })).slots]).toEqual(['cape'])
    expect([...diffCandidate(base, result({ dracorunes: { hat: { itemId: 1, rune: { kind: 'ebony' } } } })).slots]).toEqual(['hat'])
  })

  it('lists replaced, added and removed pieces in slot order', () => {
    const base = result()
    const other = result({ equipped: { cape: 2, ring1: 3, ring2: 5, amulet: 6, dofus1: 8 }, exo: {} })
    const { slots, swaps } = diffCandidate(base, other)
    expect([...slots].sort()).toEqual(['amulet', 'dofus1', 'ring2'])
    expect(swaps).toEqual([
      { slot: 'hat', fromSlot: 'hat', from: 1, to: null },
      { slot: 'amulet', fromSlot: 'amulet', from: null, to: 6 },
      { slot: 'ring2', fromSlot: 'ring2', from: 4, to: 5 },
      { slot: 'dofus1', fromSlot: 'dofus1', from: 7, to: 8 },
    ])
  })
})

describe('recent forge extras', () => {
  const config = { ...makeDefaultConfig(), stats: makeDefaultConfig().stats.map(r => (r.stat === 'ap' ? activatedReq('ap') : r)) }

  it('keeps the search effort as optional fields, and reads old runs without them as unknown', () => {
    const kept = snapshotForge({ results: [result()], config, selectedClass: 'iop', level: 200, counted: [], seconds: 41.6, tried: 9876.2 })
    expect(kept.t).toBe(42)
    expect(kept.n).toBe(9876)
    expect(recentEffort(kept)).toEqual({ seconds: 42, tried: 9876 })
    const old = snapshotForge({ results: [result({ score: 7 })], config, selectedClass: 'iop', level: 200, counted: [] })
    expect('t' in old).toBe(false)
    expect(recentEffort(old)).toEqual({ seconds: null, tried: null })
    // Stored and read back under the same key and version.
    writeRecentForges([kept, old])
    flushRecentForges()
    expect(JSON.parse(localStorage.getItem(RECENT_KEY)!)[0].v).toBe(1)
    expect(readRecentForges().map(recentEffort)).toEqual([{ seconds: 42, tried: 9876 }, { seconds: null, tried: null }])
  })

  it('tells a run age in its largest whole unit', () => {
    const now = Date.UTC(2026, 11, 29, 12)
    expect(relativeAge(now - 20_000, now)).toEqual({ value: -20, unit: 'second' })
    expect(relativeAge(now - 16 * 60_000, now)).toEqual({ value: -16, unit: 'minute' })
    expect(relativeAge(now - 5 * 3_600_000, now)).toEqual({ value: -5, unit: 'hour' })
    expect(relativeAge(now - 3 * 86_400_000, now)).toEqual({ value: -3, unit: 'day' })
    expect(relativeAge(now - 15 * 86_400_000, now)).toEqual({ value: -2, unit: 'week' })
    expect(relativeAge(now + 5000, now).value === 0).toBe(true)
  })
})
