import { DOFUS_GAME_VERSION } from '@/data/gameVersion.ts'
import type { AppItem } from '@/data/loaders.ts'
import { emptyStatBlock } from '@/engine/stats.ts'
import type { AllocatedCharacteristics, ScrolledCharacteristics, StatBlock, StatCaps } from '@/engine/types.ts'
import type { DracoruneMap } from '@/engine/dracorunes.ts'
import { whenIdle } from '@/lib/yieldToMain.ts'
import { ALL_SLOTS, type PieceSetup, type SlotId } from '@/store/buildStore.ts'
import { DEFAULTS_REV, isActive, parseConfig } from './forgeConfig.ts'
import type { DracoBuildResult } from './dracoCatalog.ts'
import { FORGE_CANDIDATES } from './forgeCompare.ts'
import type { BuildResult, OptimizerConfig } from './types.ts'

// The last forges' candidates, kept so the player can go back to them without
// forging again. Only ids and numbers are stored (never item objects): a run
// with ten candidates weighs a few KB, and is read back against the catalog
// that is loaded, so a game update or a missing item drops it.
export const RECENT_KEY = 'dofus-forge:recent-forges:v1'
export const RECENT_RUNS = 3
export const RECENT_CANDIDATES = FORGE_CANDIDATES

type StoredCandidate = {
  e:  Partial<Record<SlotId, number>>
  /** Stats that differ from an empty stat block. */
  s:  Record<string, number>
  u?: Record<string, number>
  k?: StatCaps
  q:  number
  m:  0 | 1
  ok: 0 | 1
  rm: number
  rt: number
  al: AllocatedCharacteristics
  sc: ScrolledCharacteristics
  x?: BuildResult['exo']
  r?: BuildResult['runes']
  d?: DracoruneMap
  p?: { id: string; value: number }
}

export type RecentForge = {
  v:   1
  id:  string
  at:  number
  gv:  string
  cls: string
  lvl: number
  /** The order, as the saved order is written (active goals only). */
  cfg: Record<string, unknown>
  /** Items whose passive the run counted. */
  pa:  number[]
  /** The candidate last loaded into the planner. */
  ap?: number
  /** Seconds the search ran (absent on runs saved before it was kept). */
  t?:  number
  /** Builds the search tried (absent on runs saved before it was kept). */
  n?:  number
  /** Times the same order forged these same candidates (absent means once). */
  rp?: number
  /** What each kept slot's piece carried (absent on runs saved before it was kept). */
  ks?: Partial<Record<SlotId, PieceSetup>>
  c:   StoredCandidate[]
}

export type RestoredForge = { config: OptimizerConfig; results: DracoBuildResult[]; counted: Set<number>; level: number; kept: Partial<Record<SlotId, PieceSetup>> }

const EMPTY_STATS = emptyStatBlock() as unknown as Record<string, unknown>
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const nonEmpty = <T extends object>(o: T | undefined): T | undefined => (o && Object.keys(o).length ? o : undefined)

function compactStats(stats: StatBlock): Pick<StoredCandidate, 's' | 'u' | 'k'> {
  const s: Record<string, number> = {}
  for (const [key, value] of Object.entries(stats)) {
    if (typeof value === 'number' && value !== EMPTY_STATS[key]) s[key] = value
  }
  return { s, u: nonEmpty(stats.unknownStats), k: stats.caps }
}

function expandStats(c: StoredCandidate): StatBlock {
  const stats = { ...emptyStatBlock(), ...c.s, unknownStats: { ...(c.u ?? {}) } } as StatBlock
  if (c.k) stats.caps = c.k
  return stats
}

/** A run's best candidates as a storable snapshot. `results` must already be real (Dracorunes mapped back). */
export function snapshotForge(input: {
  results:  DracoBuildResult[]
  config:   OptimizerConfig
  selectedClass: string
  level:    number
  counted:  Iterable<number>
  kept?:    Partial<Record<SlotId, PieceSetup>>
  now?:     number
  seconds?: number
  tried?:   number
}): RecentForge {
  const { stats, lockedSlots, ...rules } = input.config
  const at = input.now ?? Date.now()
  return {
    v: 1,
    id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    at,
    gv: DOFUS_GAME_VERSION,
    cls: input.selectedClass,
    lvl: input.level,
    cfg: { ...rules, stats: stats.filter(isActive), lockedSlots: [...lockedSlots], defaultsRev: DEFAULTS_REV },
    pa: [...input.counted],
    ...(nonEmpty(input.kept) ? { ks: input.kept } : {}),
    ...(input.seconds != null && Number.isFinite(input.seconds) ? { t: Math.max(0, Math.round(input.seconds)) } : {}),
    ...(input.tried != null && Number.isFinite(input.tried) ? { n: Math.max(0, Math.round(input.tried)) } : {}),
    c: input.results.slice(0, RECENT_CANDIDATES).map(r => ({
      e: { ...r.equipped },
      ...compactStats(r.stats),
      q: r.score,
      m: r.meetsRequired ? 1 : 0,
      ok: r.conditionsOk ? 1 : 0,
      rm: r.requirementsMet,
      rt: r.requirementsTotal,
      al: r.allocated,
      sc: r.scrolled,
      x: nonEmpty(r.exo),
      r: nonEmpty(r.runes),
      d: nonEmpty(r.dracorunes),
      p: r.petBonus,
    })),
  }
}

function validCandidate(c: unknown): c is StoredCandidate {
  return isRecord(c) && isRecord(c.e) && isRecord(c.s) && typeof c.q === 'number' && Number.isFinite(c.q)
    && typeof c.rm === 'number' && typeof c.rt === 'number' && isRecord(c.al) && isRecord(c.sc)
    && Object.values(c.e).every(id => typeof id === 'number')
}

function validForge(f: unknown): f is RecentForge {
  return isRecord(f) && f.v === 1 && typeof f.id === 'string' && typeof f.at === 'number' && typeof f.gv === 'string'
    && typeof f.cls === 'string' && typeof f.lvl === 'number' && isRecord(f.cfg) && Array.isArray(f.pa)
    && Array.isArray(f.c) && f.c.length > 0 && f.c.every(validCandidate)
}

// Written once the browser is idle; until then, reads see the pending list.
let pending: RecentForge[] | null = null
let cancelWrite: (() => void) | null = null

/** The stored forges of this game version, newest first. Corrupt or unreadable storage reads as none. */
export function readRecentForges(): RecentForge[] {
  if (pending) return pending
  try {
    const raw = localStorage.getItem(RECENT_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const runs = parsed.filter(validForge).filter(f => f.gv === DOFUS_GAME_VERSION)
      .map(f => (typeof f.rp === 'number' && f.rp > 1 ? f : withoutRepeat(f)))
    // Copies saved before repeats were folded collapse into their newest run.
    return runs.reduceRight<RecentForge[]>((list, f) => withForge(list, f), []).slice(0, RECENT_RUNS)
  } catch {
    return []
  }
}

function persist(list: RecentForge[]) {
  // A full storage drops the oldest forges until the rest fit.
  for (let n = list.length; n >= 0; n--) {
    try {
      if (n) localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, n)))
      else localStorage.removeItem(RECENT_KEY)
      return
    } catch { /* quota or private mode: try with fewer */ }
  }
}

/** Writes a pending list now (the page is hiding, or a test needs it on disk). */
export function flushRecentForges() {
  cancelWrite?.()
  cancelWrite = null
  const next = pending
  pending = null
  if (next) persist(next)
}

let hideHooked = false

/** Saves the list off the critical path (when the browser is idle, or as the page hides). */
export function writeRecentForges(list: RecentForge[]) {
  pending = list.slice(0, RECENT_RUNS)
  cancelWrite?.()
  cancelWrite = whenIdle(flushRecentForges)
  if (!hideHooked && typeof window !== 'undefined') {
    hideHooked = true
    window.addEventListener('pagehide', flushRecentForges)
  }
}

function withoutRepeat(f: RecentForge): RecentForge {
  if (!('rp' in f)) return f
  const { rp: _rp, ...rest } = f
  return rest
}

const runKey = (f: RecentForge) => JSON.stringify([f.gv, f.cls, f.lvl, f.cfg, f.pa, f.c])

/**
 * Puts a run first. A new run with the same order and the same candidates as a
 * stored one replaces it instead of filling the list with copies: it keeps the
 * new time, counts the repeat and keeps the candidate loaded from the old one.
 */
export function withForge(list: RecentForge[], entry: RecentForge): RecentForge[] {
  const key = runKey(entry)
  const twin = list.find(f => f.id !== entry.id && runKey(f) === key)
  const first = twin
    ? { ...entry, rp: (twin.rp ?? 1) + (entry.rp ?? 1), ...(entry.ap == null && twin.ap != null ? { ap: twin.ap } : {}) }
    : entry
  return [first, ...list.filter(f => f.id !== entry.id && f !== twin)].slice(0, RECENT_RUNS)
}

/** The goals (stat keys) a stored order asked for. */
export function recentGoals(entry: RecentForge): string[] {
  const stats = Array.isArray(entry.cfg.stats) ? (entry.cfg.stats as unknown[]) : []
  return stats.flatMap(r => (isRecord(r) && typeof r.stat === 'string' ? [r.stat] : []))
}

/** Every piece (and Dracorune source) still in the catalog. */
export function forgeResolvable(entry: RecentForge, itemsById: ReadonlyMap<number, AppItem>): boolean {
  return entry.c.every(c =>
    Object.values(c.e).every(id => id == null || itemsById.has(id))
    && Object.values(c.d ?? {}).every(d => itemsById.has(d.itemId)))
}

/** A stored forge back as results the cards and loadBuild take, or null when it no longer applies. */
export function restoreForge(entry: RecentForge, itemsById: ReadonlyMap<number, AppItem>): RestoredForge | null {
  if (entry.gv !== DOFUS_GAME_VERSION || !forgeResolvable(entry, itemsById)) return null
  const results = entry.c.map((c): DracoBuildResult => {
    const equipped: Partial<Record<SlotId, number>> = {}
    for (const slot of ALL_SLOTS) if (typeof c.e[slot] === 'number') equipped[slot] = c.e[slot]
    return {
      equipped,
      stats: expandStats(c),
      score: c.q,
      meetsRequired: c.m === 1,
      conditionsOk: c.ok === 1,
      allocated: c.al,
      scrolled: c.sc,
      exo: c.x ?? {},
      runes: c.r ?? {},
      requirementsMet: c.rm,
      requirementsTotal: c.rt,
      dracorunes: c.d ?? {},
      ...(c.p ? { petBonus: c.p } : {}),
    }
  })
  return {
    config: parseConfig(entry.cfg), results, counted: new Set(entry.pa.filter(n => typeof n === 'number')),
    level: entry.lvl, kept: isRecord(entry.ks) ? entry.ks : {},
  }
}

/** How a stored count reads: a finite non-negative number, or null for runs saved without it. */
const storedCount = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null)

/** What the search spent on a run: seconds and builds tried, null when the run predates them. */
export function recentEffort(entry: RecentForge): { seconds: number | null; tried: number | null } {
  return { seconds: storedCount(entry.t), tried: storedCount(entry.n) }
}

const AGE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60], ['minute', 60], ['hour', 24], ['day', 7], ['week', 4.35], ['month', 12], ['year', Infinity],
]

/** A run's age as the largest whole unit (negative: in the past), for Intl.RelativeTimeFormat. */
export function relativeAge(at: number, now: number): { value: number; unit: Intl.RelativeTimeFormatUnit } {
  let amount = Math.max(0, now - at) / 1000
  for (const [unit, size] of AGE_STEPS) {
    if (amount < size) return { value: -Math.floor(amount), unit }
    amount /= size
  }
  return { value: -Math.floor(amount), unit: 'year' }
}
