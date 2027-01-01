import { useState, useRef, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useBuildStore, useDracorunes, ALL_SLOTS, type PieceSetup, type SlotId } from '@/store/buildStore.ts'
import { dracoforgeGateOpen } from '@/data/versionGate.ts'
import { limitTranscendence, normalizeDracoResult, prepareDracoCatalog, wearVariants, type DracoBuildResult } from './dracoCatalog.ts'
import { useDataStore } from '@/store/dataStore.ts'
import type { OptimizerConfig, BuildResult, ForgeReport, ForgeRequirement, ForgePreset, OptimizerStatKey, ForgeDamage } from './types.ts'
import { castCap, damageSpells, damageWire, entriesWire, orderSpells, playedElements, suggestedSpells, type WireEntry } from './forgeDamage.ts'
import { AUTO_PASSES, autoStep, forgedSheet, rotationEntries, type AutoRun } from './autoCombo.ts'
import { bestRotations, rotationSpells, type Rotation } from './rotation.ts'
import { weaponDamageSpell, WEAPON_SKILL_ID } from './comboSim.ts'
import { equippedSpellEffects } from '@/features/spells/itemSpellModifiers.ts'
import { useCombatStats } from '@/store/useCombatStats.ts'
import { replaceBuild } from '@/store/historyStore.ts'
import { startForgeRun, finishForgeRun } from '@/features/builds/api.ts'
import type { LogEntry, ScorePoint } from './ForgeParts.tsx'
import type { AppCondition, AppItem } from '@/data/loaders.ts'
import { STAT_MAP } from '@/engine/statMap.ts'
import { OPTIMIZER_STATS, STAT_GROUPS, POWER_BOOSTED, runeStatLabelKey } from './statList.ts'
import { damagePassiveMode, targetResistances, isActive, loadSavedConfig, withCasts, persistConfig, exosLeft, signed, toWireConfig, withLegendaryBans } from './forgeConfig.ts'
import { loadForgeResult } from './loadForgeResult.ts'
import { countedRunes, flattenRunes } from '@/engine/runes.ts'
import { passiveBonus, type PassiveBonus, type PassiveStat } from '@/engine/passives.ts'
import { legendaryStatBonus } from '@/engine/petLegendary.ts'
import { useForgePicks, planRequired } from './forgePicks.ts'
import type { SharedOrder } from './forgeShare.ts'
import { buildSnapshotFromState } from '@/features/share/codec.ts'
import { forgePassiveState, forgePassiveEffects, passiveStateFor, petBonusWire, withOverrides } from './forgePassives.ts'
import { track } from '@/lib/analytics.ts'
import { playForgeDone } from '@/lib/sound.ts'
import { CANDIDATE_CHOICES, FORGE_CANDIDATES, pieceKey } from './forgeCompare.ts'
import { RECENT_RUNS, forgeResolvable, readRecentForges, recentEffort, restoreForge, snapshotForge, withForge, writeRecentForges, type RecentForge } from './recentForges.ts'

// The Forge's search and order, shared by every presentation: phases, the
// order config and its persistence, the Workers and their reports, heat,
// tempering, bellows, the log, and loading a result into the planner.

export type ForgePhase = 'locked' | 'order' | 'forging' | 'forged'
export type Equipped = Partial<Record<SlotId, number>>

export const SLOT_LABEL_KEY: Record<SlotId, string> = {
  hat:       'slot_hat',
  cape:      'slot_cape',
  amulet:    'slot_amulet',
  ring1:     'slot_ring1',
  ring2:     'slot_ring2',
  belt:      'slot_belt',
  boots:     'slot_boots',
  weapon:    'slot_weapon',
  shield:    'slot_shield',
  companion: 'slot_companion',
  sidekick:  'slot_sidekick',
  dofus1:    'slot_dofus1',
  dofus2:    'slot_dofus2',
  dofus3:    'slot_dofus3',
  dofus4:    'slot_dofus4',
  dofus5:    'slot_dofus5',
  dofus6:    'slot_dofus6',
}

export const META_MAP = new Map(OPTIMIZER_STATS.map(m => [m.key, m]))
// Goals read in the order the picker lists them; the engine keeps OPTIMIZER_STATS order.
const GOAL_ORDER = new Map(STAT_GROUPS.flatMap(g => g.statKeys).map((k, i) => [k, i]))
const goalOrder = (k: OptimizerStatKey) => GOAL_ORDER.get(k) ?? GOAL_ORDER.size

// Measured on real multi-basin orders: every Worker keeps at least 24
// islands (fewer per Worker let one basin take them all over), and a run
// keeps at least 96 islands overall. 2 Workers x 24 found the best piece
// 3/8 times with runes; 4 x 24 and 8 x 24 found it 8/8.
type DracoVariants = ReturnType<typeof prepareDracoCatalog>['variants']
// The last Dracorune catalog a Worker expanded, kept so that forging the same
// order again (a relight, another try) skips the expansion. Valid only for the
// same data arrays and the same key (wire config, base and staged runes).
type PreparedCatalog = { key: string; equipment: unknown; sets: unknown; catalog: Blob | string; variants: DracoVariants }
const ISLANDS_PER_WORKER = 24
// A pin or veto on the anvil while the search runs relights it this long
// after the last click, so several picks in a row cost one restart.
const REPICK_MS = 600
// No word from any Worker for this long while the engine starts (a .wasm
// download that hangs, a thread that never answers): the forge stops with an
// error instead of "Starting the engine" forever. Catalog progress counts.
export const ENGINE_START_STALL_MS = 45_000
const MIN_TOTAL_ISLANDS = 96
export const HW = Math.max(1, globalThis.navigator?.hardwareConcurrency || 4)
// Turbo: one more Worker polishes copies of the best builds while the
// others search (see the polisher in optimizer.worker.ts). Engine memory
// measured per Worker on the bench orders: 82 MB median, 89 MB at most.
export const TURBO_MB = 90
const TURBO_KEY = 'dofus-forge-turbo'
/**
 * Whether this device can run the polisher beside `threads` search Workers:
 * a free core for it, not a phone or tablet, and at least 4 GB of memory
 * where the browser says (Chromium only).
 */
export function turboAvailable(threads: number): boolean {
  const nav = globalThis.navigator as (Navigator & { deviceMemory?: number; userAgentData?: { mobile?: boolean } }) | undefined
  if (HW <= threads) return false
  if (nav?.userAgentData?.mobile || globalThis.matchMedia?.('(pointer: coarse)').matches) return false
  return (nav?.deviceMemory ?? 8) >= 4
}
// How many distinct builds the results offer (1 shows only the masterpiece).
const CANDIDATES_KEY = 'dofus-forge-candidates'
export const DEFAULT_CANDIDATES = 5
/** A candidate count the player can pick (CANDIDATE_CHOICES): the nearest one, five by default. */
export function clampCandidates(n: unknown): number {
  const v = typeof n === 'string' && n.trim() !== '' ? Number(n) : n
  if (typeof v !== 'number' || !Number.isFinite(v)) return DEFAULT_CANDIDATES
  return CANDIDATE_CHOICES.reduce<number>((best, c) => (Math.abs(c - v) < Math.abs(best - v) ? c : best), CANDIDATE_CHOICES[0])
}
function loadCandidates(): number {
  try {
    return clampCandidates(localStorage.getItem(CANDIDATES_KEY))
  } catch {
    return DEFAULT_CANDIDATES
  }
}
function loadTurbo(): boolean {
  try {
    return localStorage.getItem(TURBO_KEY) === '1'
  } catch {
    return false
  }
}
const BELLOWS_COOLDOWN_MS = 4000
const LOG_SIZE = 7
const SCORE_HISTORY_SIZE = 60
// The page redraws the search at most this often: with 8 Workers reporting
// every ~150 ms, redrawing on each report kept a phone's page thread busy.
const UI_EVERY_MS = 250

// How long and how wide the Forge searches. It tempers on its own once
// `stallSec` seconds went by without a significant gain (see PLATEAU_GAIN),
// MISSING_STALL_FACTOR times longer while a minimum is still missing;
// `capSec` is the hard limit (Infinity: only the player tempers).
// Calibrated with the plateau_profile bench (8 orders, 30 browser-like runs,
// 8 Workers): the longest wait before a last gain was under 8 s on most
// orders and up to 22 s on two; a 30 s window lost something in 1 run of 30
// (0.4%), 15 s in 5, 10 s in 7.
export type ForgeSettings = { threads: number; stallSec: number; capSec: number; temperMs: number }
export const INTENSITY: Record<ForgePreset, ForgeSettings> = {
  quick:    { threads: Math.min(4, HW),                                  stallSec: 15,       capSec: 45,       temperMs: 1500 },
  standard: { threads: Math.min(HW, 8, Math.max(4, Math.floor(HW / 2))), stallSec: 30,       capSec: 120,      temperMs: 3000 },
  master:   { threads: Math.min(8, HW),                                  stallSec: 60,       capSec: 300,      temperMs: 6000 },
  eternal:  { threads: Math.min(8, HW),                                  stallSec: Infinity, capSec: Infinity, temperMs: 6000 },
}
const MISSING_STALL_FACTOR = 1.5

/** What a forge runs with: a preset, or the player's own settings. */
export function forgeSettings(config: Pick<OptimizerConfig, 'intensity' | 'custom'>): ForgeSettings {
  if (config.intensity !== 'custom') return INTENSITY[config.intensity]
  const { threads, capSec, stallSec } = config.custom
  return { threads: Math.max(1, Math.min(HW, threads)), stallSec, capSec: capSec > 0 ? capSec : Infinity, temperMs: 3000 }
}

/** The preset a custom run is filed under in the usage stats (they only know the presets). */
export function statsIntensity(config: Pick<OptimizerConfig, 'intensity' | 'custom'>): ForgePreset {
  if (config.intensity !== 'custom') return config.intensity
  const cap = config.custom.capSec
  return cap <= 0 ? 'eternal' : cap <= 45 ? 'quick' : cap <= 180 ? 'standard' : 'master'
}
// Only a gain of at least this share of the quality (or 1 point) keeps the
// forge hot. With transcendence runes the hammer keeps finding +1/+2 rune
// swaps for a long time; those still show, but no longer stop the forge
// from settling once the piece is essentially done.
const PLATEAU_GAIN = 0.002
// Visual heat scale for the eternal forge, which never cools on its own:
// seconds without a significant gain until it shows as settled.
const ETERNAL_HEAT_SCALE = 60

// Rings and Dofus slots are interchangeable, so they compare as sets. The
// search gives every Dracorune conversion an item id of its own; in a result
// mapped back to real items (a reopened forge) the conversion tells them apart.
export function fingerprint(r: DracoBuildResult): string {
  const part = (s: SlotId): string => {
    const id = String(r.equipped[s] ?? 0)
    return r.dracorunes?.[s] ? pieceKey(r, s) ?? id : id
  }
  const rings = [part('ring1'), part('ring2')].sort()
  const dofus = (['dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6'] as SlotId[]).map(part).sort()
  const rest = ALL_SLOTS.filter(s => !s.startsWith('ring') && !s.startsWith('dofus')).map(part)
  return [...rest, ...rings, ...dofus].join(',')
}

/** The distinct builds (by fingerprint) offered as candidates, best first. */
export function topCandidates<T extends BuildResult>(results: readonly T[], limit: number = FORGE_CANDIDATES): T[] {
  const max = clampCandidates(limit)
  const seen = new Set<string>()
  const top: T[] = []
  for (const r of results) {
    if (top.length === max) break
    const fp = fingerprint(r)
    if (seen.has(fp)) continue
    seen.add(fp)
    top.push(r)
  }
  return top
}

const converted = (r: DracoBuildResult) => Object.keys(r.dracorunes ?? {}).length > 0

type Ranked = Pick<BuildResult, 'meetsRequired' | 'requirementsMet' | 'score'>
/** How many of the order's goals a build meets; one meeting them all outranks every other. */
export const goalTier = (r: Pick<BuildResult, 'meetsRequired' | 'requirementsMet'>) => (r.meetsRequired ? Infinity : r.requirementsMet)

/**
 * The order results show in: a build meeting every minimum first, then
 * quality (the owner prefers -20 missing a goal by a little over -200
 * meeting one more), then the most minimums met between equal qualities.
 */
export function compareResults(a: Ranked, b: Ranked): number {
  if (a.meetsRequired !== b.meetsRequired) return a.meetsRequired ? -1 : 1
  if (Math.abs(a.score - b.score) > 1e-9) return b.score - a.score
  return b.requirementsMet - a.requirementsMet
}

export const ranksAbove = (a: Ranked, b: Ranked | null | undefined) => !b || compareResults(a, b) < 0

export type KeptResult = { result: BuildResult; worker: number }
// Builds a run keeps across reports: a Worker's next report can leave out a
// build it reported before, which made the top flicker.
const KEPT_SIZE = 40

/** Merges builds into `into` by fingerprint, keeping the better of each. */
export function keepBest(into: Map<string, KeptResult>, reports: (ForgeReport | null)[]): Map<string, KeptResult> {
  reports.forEach((r, w) => r?.results.forEach(result => {
    const fp = fingerprint(result)
    const existing = into.get(fp)
    if (!existing || ranksAbove(result, existing.result)) into.set(fp, { result, worker: w })
  }))
  return into
}

/** Ranks kept builds and drops all but the best `KEPT_SIZE`, in place. */
export function rankKept(kept: Map<string, KeptResult>): KeptResult[] {
  const ranked = [...kept.entries()].sort((a, b) => compareResults(a[1].result, b[1].result))
  ranked.slice(KEPT_SIZE).forEach(([fp]) => kept.delete(fp))
  const top = ranked.slice(0, KEPT_SIZE).map(([, k]) => k)
  // Equal goals and quality = only filler items differ, not a real alternative.
  return top.filter((r, i) => i === 0 || goalTier(r.result) !== goalTier(top[i - 1].result) || Math.abs(r.result.score - top[i - 1].result.score) > 1e-6)
}

export function mergeResults(reports: (ForgeReport | null)[]): KeptResult[] {
  return rankKept(keepBest(new Map(), reports))
}

export function targetValue(result: BuildResult, stat: OptimizerStatKey): number {
  const own = (result.stats as unknown as Record<string, number>)[stat] ?? 0
  return POWER_BOOSTED.has(stat) ? own + result.stats.power : own
}

export function formatCount(n: number, lang: string): string {
  const short = (v: number) => v.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  if (n >= 1e9) return `${short(n / 1e9)}B`
  if (n >= 1e6) return `${short(n / 1e6)}M`
  if (n >= 1e3) return `${short(n / 1e3)}k`
  return String(n)
}

/**
 * A build to start from, with every pinned piece in the slot the engine gives
 * it (planRequired): a ring or Dofus the build wears in another slot trades
 * places, since the engine refuses a build that would wear the piece twice.
 */
export function seedWithPins(equipped: Equipped, pins: readonly { id: number; slot: SlotId }[], realId: (id: number) => number = id => id): Equipped {
  const seed = { ...equipped }
  const wears = (slot: SlotId, id: number) => seed[slot] != null && realId(seed[slot]) === id
  for (const { id, slot } of pins) {
    const from = wears(slot, id) ? null : ALL_SLOTS.find(s => wears(s, id))
    if (!from) continue
    const displaced = seed[slot]
    seed[slot] = seed[from]
    if (displaced == null) delete seed[from]
    else seed[from] = displaced
  }
  return seed
}

/** One minimum of the order against a forged piece: reached or not. */
export function requirementChecks(reqs: ForgeRequirement[], result: BuildResult) {
  return reqs
    .filter(r => r.minimum > 0)
    .flatMap(r => {
      const meta = META_MAP.get(r.stat)
      if (!meta) return []
      const value = targetValue(result, r.stat)
      return [{ requirement: r, meta, value, ok: value >= r.minimum }]
    })
}

/**
 * Why a build cannot be worn or breaks the order, whatever its minimums: the
 * worn pieces whose own condition it fails, read as the engine reads them,
 * and the strict caps it goes over. `passives`: the combat passives its sheet
 * counts, which the game leaves out when it checks a condition.
 */
export function buildFaults(reqs: ForgeRequirement[], result: BuildResult, pieces: readonly AppItem[], level: number, passives: PassiveBonus = {}) {
  const worn = new Map<number, Set<number>>()
  for (const { set_id, ankama_id } of pieces) if (set_id != null) worn.set(set_id, (worn.get(set_id) ?? new Set()).add(ankama_id))
  const activeSets = [...worn.values()].filter(ids => ids.size >= 2).length
  const actual = (stat: string): number | null => {
    if (stat === 'Be level {0} or higher') return level
    if (stat === 'Set bonus') return activeSets
    const key = STAT_MAP[stat]
    return key ? ((result.stats as unknown as Record<string, number>)[key] ?? 0) - (passives[key as PassiveStat] ?? 0) : null
  }
  const holds = ({ stat, operator, value: limit }: AppCondition): boolean | null => {
    const value = actual(stat)
    if (value == null) return null
    return operator === '>' ? value > limit : operator === '<' ? value < limit : operator === '>=' ? value >= limit : operator === '<=' ? value <= limit : value === limit
  }
  const conditions = result.conditionsOk ? [] : pieces.flatMap(item => (item.conditions ?? []).flatMap(condition => {
    const known = [condition, ...(condition.or ?? [])].map(holds).filter(h => h != null)
    return !known.length || known.includes(true) ? [] : [{ item, condition }]
  }))
  const unequippable = pieces.find(item => item.restriction === 'unequippable')
  const alone = pieces.find(item => item.only_set && pieces.some(other => other.set_id !== item.only_set))
  const caps = reqs.flatMap(r => {
    const meta = META_MAP.get(r.stat), value = targetValue(result, r.stat)
    return meta && r.strictCap && r.cap != null && value > Math.max(r.cap, r.minimum) ? [{ meta, value, cap: r.cap }] : []
  })
  return { unequippable, alone, conditions, caps }
}

/**
 * What the piece has beyond each minimum and what that is worth in ley, so
 * the player knows how much room is left to ask for more. A stat asked for
 * without a minimum that ends up below 0 takes ley off, as in the engine.
 */
export function surplusRows(reqs: ForgeRequirement[], result: BuildResult) {
  const rows = reqs
    .filter(r => r.weight > 0)
    .map(r => {
      const raw = targetValue(result, r.stat)
      const counted = r.cap != null ? Math.min(raw, r.cap) : raw
      const extra = counted - r.minimum
      return { r, raw, extra, worth: extra * r.weight, capped: r.cap != null && raw >= r.cap }
    })
    .filter(x => x.extra > 0 || (x.extra < 0 && x.r.minimum <= 0))
    .sort((a, b) => b.worth - a.worth)
  return { rows, total: rows.reduce((sum, x) => sum + x.worth, 0) }
}

/** State and actions of La Forjadora while its dialog is open. */
export function useForge({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation()

  const selectedClass = useBuildStore(s => s.selectedClass)

  const [phase,          setPhase]          = useState<ForgePhase>(() => selectedClass ? 'order' : 'locked')
  const [config,         setConfig]         = useState<OptimizerConfig>(loadSavedConfig)
  const [results,        setResults]        = useState<BuildResult[]>([])
  const [heat,           setHeat]           = useState(1)
  const [tempering,      setTempering]      = useState(false)
  const [elapsed,        setElapsed]        = useState(0)
  const [strikes,        setStrikes]        = useState(0)
  const [burst,          setBurst]          = useState(0)
  const [log,            setLog]            = useState<LogEntry[]>([])
  const [bellowsReady,   setBellowsReady]   = useState(true)
  const [settled,        setSettled]        = useState(false)
  const [scoreHistory,   setScoreHistory]   = useState<ScorePoint[]>([])
  const [error,          setError]          = useState<string | null>(null)
  // Share of the Dracorune catalog prepared (0-1) before the search starts; null otherwise.
  const [prep,           setPrep]           = useState<number | null>(null)
  // Automatic combo: the pass running, and the rotation the kept pass plays.
  const [autoPass,       setAutoPass]       = useState<{ pass: number; max: number } | null>(null)
  const [autoRotation,   setAutoRotation]   = useState<Rotation | null>(null)
  const [turbo,          setTurboState]     = useState(loadTurbo)
  const [candidateCount, setCandidateState] = useState(loadCandidates)
  // Read by rememberForge, which runs from the Workers' callbacks.
  const candidateCountRef = useRef(candidateCount)
  candidateCountRef.current = candidateCount
  // The last forges' candidates (see recentForges.ts); the one on screen, and
  // when it was forged if it was reopened rather than just forged.
  const [recent,         setRecent]         = useState<RecentForge[]>(readRecentForges)
  const [runId,          setRunId]          = useState<string | null>(null)
  const [reopened,       setReopened]       = useState<{ at: number; level: number; kept: Partial<Record<SlotId, PieceSetup>> } | null>(null)
  const reopenedAt = reopened?.at ?? null
  // The Workers' callbacks close over the render that lit the forge.
  const recentRef = useRef(recent)
  recentRef.current = recent
  // The last forge the player deleted, so "Undo" can put it back where it was.
  const removedRef = useRef<{ entry: RecentForge; index: number; wasRun: boolean } | null>(null)
  // The class whose damage spells the player unticked down to none.
  const [emptiedFor,     setEmptiedFor]     = useState<string | null>(null)
  const [showSlots,      setShowSlots]      = useState(false)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => {
    const cfg = loadSavedConfig()
    const activeKeys = new Set(cfg.stats.filter(isActive).map(s => s.stat))
    return new Set(STAT_GROUPS.filter(g => g.defaultOpen || g.statKeys.some(k => activeKeys.has(k))).map(g => g.key))
  })

  const workersRef   = useRef<Worker[]>([])
  // The polisher's index in workersRef (turbo), -1 without one; and the
  // search Workers' count, which come first.
  const polishRef    = useRef(-1)
  const searchCountRef = useRef(0)
  // Builds already handed to the polisher (fingerprints), once its engine is built.
  const fedRef       = useRef<Set<string>>(new Set())
  const polishReadyRef = useRef(false)
  const reportsRef   = useRef<(ForgeReport | null)[]>([])
  // The best builds this run found, kept across reports (see keepBest).
  const keptRef      = useRef<Map<string, KeptResult>>(new Map())
  const temperedRef  = useRef<Set<number>>(new Set())
  // Workers that crashed or failed: the forge goes on with the others.
  const deadRef      = useRef<Set<number>>(new Set())
  const readyRef     = useRef(0)
  // The search itself has started (every live Worker built its engine).
  const searchingRef = useRef(false)
  // The first Worker is still expanding the Dracorune catalog the others wait for.
  const catalogPendingRef = useRef(false)
  const flushRef     = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastFlushRef = useRef(-Infinity)
  const bestRef      = useRef<{ top: BuildResult | null; generation: number }>({ top: null, generation: 0 })
  const plateauRef   = useRef({ score: -Infinity, at: 0 })
  const prevBestRef  = useRef<BuildResult | null>(null)
  const generationRef = useRef(0)
  const startRef     = useRef(0)
  const runRef       = useRef<Promise<number | null> | null>(null)
  // Milliseconds this use of the Forge ran before its last relight.
  const spentRef     = useRef(0)
  const finishingRef = useRef(false)
  // The automatic combo's run: its passes, the entries the running pass scores, the pieces tried so far.
  const autoRef      = useRef<{ run: AutoRun; entries: WireEntry[] | null; tried: number } | null>(null)
  // The pins and vetoes the running search was lit with.
  const litPicksRef  = useRef<{ required: readonly number[]; banned: readonly number[] } | null>(null)
  const presetRef    = useRef<ForgeSettings>(INTENSITY.standard)
  const logIdRef     = useRef(0)
  // Items whose passive the current forge counts (marked on the result cards).
  const countedPassivesRef = useRef<ReadonlySet<number>>(new Set())
  // Dofus 3.8 Dracorunas: synthetic-item-id -> real item + conversion map
  // from the last lightForge() catalog expansion, consumed by loadBuild().
  const dracoVariantsRef = useRef<DracoVariants>(new Map())
  const preparedRef = useRef<PreparedCatalog | null>(null)
  // Which catalog the ids of the last forge's converted pieces belong to.
  const catalogKeyRef = useRef('')
  // Last message from any Worker of this forge (the start-up watchdog).
  const signalRef = useRef(0)
  // Debounced: every keystroke in a minimum / ley / cap field is a config
  // change. The unmount flush keeps the last edit when the modal closes
  // inside the debounce window.
  const latestConfigRef = useRef(config)
  latestConfigRef.current = config
  useEffect(() => {
    const id = setTimeout(() => persistConfig(config), 400)
    return () => clearTimeout(id)
  }, [config])
  useEffect(() => () => persistConfig(latestConfigRef.current), [])
  useEffect(() => () => terminateWorkers(), [])
  useEffect(() => {
    if (bellowsReady || phase !== 'forging') return
    const timer = setTimeout(() => setBellowsReady(true), BELLOWS_COOLDOWN_MS)
    return () => clearTimeout(timer)
  }, [bellowsReady, phase])

  useEffect(() => {
    if (open && !selectedClass) setPhase('locked')
    else if (open && selectedClass) setPhase(p => p === 'locked' ? 'order' : p)
  }, [open, selectedClass])

  // Clock for the forging screen and the hard time limit.
  useEffect(() => {
    if (phase !== 'forging') return
    const id = setInterval(() => {
      const secs = (performance.now() - startRef.current) / 1000
      setElapsed(Math.floor(secs))
      if (!searchingRef.current && !finishingRef.current && performance.now() - signalRef.current > ENGINE_START_STALL_MS) {
        setError(t('fg_engine_stopped'))
        if (keptRef.current.size) return completeForging()
        terminateWorkers()
        setPhase('order')
        return
      }
      // The limit counts search time only, not the Workers' setup.
      if (searchingRef.current && secs >= presetRef.current.capSec) finishForging()
    }, 1000)
    return () => clearInterval(id)
  }, [phase])

  const level         = useBuildStore(s => s.level)
  const allocated     = useBuildStore(s => s.allocated)
  const scrolled      = useBuildStore(s => s.scrolled)
  const equipped      = useBuildStore(s => s.equipped)
  const runes         = useBuildStore(s => s.runes)
  const plannerPassives = useBuildStore(s => s.passives)
  const equipment     = useDataStore(s => s.equipment)
  const sets          = useDataStore(s => s.sets)
  const spellData     = useDataStore(s => s.spells)
  const spellLang     = useDataStore(s => s.lang)
  const loadSpells    = useDataStore(s => s.loadSpells)
  const required      = useForgePicks(s => s.required)
  const banned        = useForgePicks(s => s.banned)
  const { require: pinItem, ban: banItem, release: releaseItem } = useForgePicks.getState()
  const itemsById     = useMemo(() => new Map((equipment ?? []).map(it => [it.ankama_id, it])), [equipment])
  const placements    = useMemo(
    () => planRequired(required, itemsById, config.lockedSlots, equipped, level),
    [required, itemsById, config.lockedSlots, equipped, level],
  )

  // Damage mode reads the class's spells at the character's grade.
  useEffect(() => {
    if (open && selectedClass) void loadSpells(spellLang, selectedClass)
  }, [open, selectedClass, spellLang, loadSpells])
  const classSpells   = selectedClass ? spellData.get(selectedClass)?.spells ?? null : null
  const damageCatalog = useMemo(() => (classSpells ? damageSpells(classSpells, level) : []), [classSpells, level])
  const damageChosen  = useMemo(() => orderSpells(damageCatalog, config.damage), [damageCatalog, config.damage])
  // The build as it stands: what its spells hit for now, and the elements it plays.
  const passiveMode = damagePassiveMode(config)
  const resistances = targetResistances(config.damage)
  const passiveState = useMemo(() => withOverrides(forgePassiveState(passiveMode, plannerPassives), config.passiveOverrides),
    [passiveMode, plannerPassives, config.passiveOverrides])
  // Old orders preview the planner's current sheet. An explicit damage rule previews its own assumptions.
  const previewPassives = useMemo(() => {
    if (!config.damage.on || config.damage.passives === undefined) return undefined
    return passiveMode === 'off' ? {} : passiveStateFor(passiveState, Object.values(equipped), new Set(config.passiveExcluded), sets ?? [])
  }, [config.damage.on, config.damage.passives, passiveMode, passiveState, equipped, config.passiveExcluded, sets])
  const currentStats = useCombatStats(previewPassives, !(config.damage.on && config.damage.passives === false))
  const goalChars     = config.stats.filter(r => r.minimum > 0 || r.weight > 0).map(r => r.stat as string)
  const played        = playedElements(goalChars, currentStats)

  function setDamage(patch: Partial<Pick<ForgeDamage, 'on' | 'hit' | 'auto' | 'buffs' | 'passives' | 'useResistances' | 'resistances'>>) {
    if (patch.on) setEmptiedFor(null)
    setConfig(c => ({ ...c, damage: { ...c.damage, ...patch } }))
  }

  // Picks this class's spells. The list is one for every class (no two share
  // a spell id), so the other classes' picks stay for when they come back.
  function pickSpells(ids: number[]) {
    setEmptiedFor(ids.length ? null : selectedClass)
    const own = new Set(damageCatalog.map(s => s.spell.id))
    setConfig(c => {
      const spells = [...ids, ...c.damage.spells.filter(id => !own.has(id))]
      return { ...c, damage: withCasts({ ...c.damage, spells }, c.damage.casts) }
    })
  }

  // How many times the combo casts one of this class's spells, within its casts per turn.
  function setCasts(id: number, n: number) {
    const s = damageCatalog.find(x => x.spell.id === id)
    if (!s) return
    const next = Math.max(1, Math.min(castCap(s), Math.round(n)))
    setConfig(c => ({ ...c, damage: withCasts(c.damage, { ...c.damage.casts, [id]: next }) }))
  }

  // Damage mode with none of this class's spells picked (just turned on, a
  // new class, an order from another class): the ones the build plays. Not
  // when the player emptied the list to start from none.
  const needsPick = config.damage.on && damageCatalog.length > 0 && !damageChosen.length && emptiedFor !== selectedClass
  useEffect(() => {
    if (!needsPick) return
    const picked = suggestedSpells(damageCatalog, played)
    if (picked.length) pickSpells(picked)
  }, [needsPick]) // eslint-disable-line react-hooks/exhaustive-deps

  // The order as it is shared or kept with a forge: this class's spells only.
  const ownOrder = useMemo(
    () => (damageCatalog.length ? { ...config, damage: withCasts({ ...config.damage, spells: damageChosen.map(s => s.spell.id) }, config.damage.casts) } : config),
    [config, damageCatalog, damageChosen],
  )

  // A piece pinned or vetoed on the anvil while the search runs: the search
  // relights with it, starting from the builds it had already found (those
  // that still fit) so nothing good is lost. Not while tempering: then the
  // pick counts in the next forge.
  const relightRef = useRef<() => void>(() => {})
  relightRef.current = () => {
    const lit = litPicksRef.current
    if (phase !== 'forging' || finishingRef.current || !lit || (lit.required === required && lit.banned === banned)) return
    lightForge(results, true)
  }
  useEffect(() => {
    if (phase !== 'forging') return
    const id = setTimeout(() => relightRef.current(), REPICK_MS)
    return () => clearTimeout(id)
  }, [required, banned, phase])

  function terminateWorkers() {
    workersRef.current.forEach(w => w.terminate())
    workersRef.current = []
    reportsRef.current = []
    deadRef.current = new Set()
    searchingRef.current = false
    if (flushRef.current != null) clearTimeout(flushRef.current)
    flushRef.current = null
  }

  const liveWorkers = () => workersRef.current.filter((_, i) => !deadRef.current.has(i))
  const searchWorkers = () => workersRef.current.filter((_, i) => !deadRef.current.has(i) && i !== polishRef.current)

  function setCandidateCount(n: number) {
    const next = clampCandidates(n)
    setCandidateState(next)
    try {
      localStorage.setItem(CANDIDATES_KEY, String(next))
    } catch { /* private mode: the choice lasts this visit */ }
  }

  function setTurbo(on: boolean) {
    setTurboState(on)
    try {
      localStorage.setItem(TURBO_KEY, on ? '1' : '0')
    } catch { /* private mode: the choice lasts this visit */ }
  }

  function stopAuto() {
    autoRef.current = null
    setAutoPass(null)
  }

  function handleClose() {
    terminateWorkers()
    stopAuto()
    setPhase(selectedClass ? 'order' : 'locked')
    setResults([])
    setReopened(null)
    onClose()
  }

  function addLog(text: string, tone: LogEntry['tone']) {
    setLog(l => [{ id: logIdRef.current++, text, tone }, ...l].slice(0, LOG_SIZE))
  }

  function updateReq(next: ForgeRequirement) {
    if (isActive(next)) {
      const group = STAT_GROUPS.find(g => g.statKeys.includes(next.stat))
      if (group) setExpandedGroups(s => new Set([...s, group.key]))
    }
    setConfig(c => ({ ...c, stats: c.stats.map(s => s.stat === next.stat ? next : s) }))
  }

  function toggleGroup(key: string) {
    setExpandedGroups(s => {
      const n = new Set(s)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })
  }

  function toggleSlot(slot: SlotId) {
    setConfig(c => {
      const ls = new Set(c.lockedSlots)
      if (ls.has(slot)) ls.delete(slot)
      else ls.add(slot)
      return { ...c, lockedSlots: ls }
    })
  }

  // Narrates what changed between the previous best piece and the new one.
  // Returns a short label for the most notable change (a minimum just met,
  // or every one of them at once), for the score history chart's markers.
  function narrate(next: BuildResult): string | null {
    const prev = prevBestRef.current
    prevBestRef.current = next
    if (!prev) {
      addLog(t('optimizer_log_first', { q: Math.round(next.score).toLocaleString(i18n.language) }), 'gold')
      return null
    }
    addLog(t('optimizer_log_better', { q: Math.round(next.score).toLocaleString(i18n.language), d: signed(next.score - prev.score, i18n.language) }), 'gold')
    let milestone: string | null = null
    for (const r of config.stats.filter(x => x.minimum > 0)) {
      const before = targetValue(prev, r.stat) >= r.minimum
      const now = targetValue(next, r.stat) >= r.minimum
      const meta = META_MAP.get(r.stat)
      if (!before && now && meta) {
        addLog(t('optimizer_log_minimum', { stat: t(meta.tKey), value: targetValue(next, r.stat) }), 'good')
        if (!milestone) milestone = `${t(meta.tKey)} ${targetValue(next, r.stat).toLocaleString(i18n.language)}`
      }
    }
    let runesLogged = 0
    for (const [slot, rune] of Object.entries(next.runes) as [SlotId, { stat: string; value: number }][]) {
      const old = prev.runes[slot]
      if (runesLogged < 2 && (!old || old.stat !== rune.stat)) {
        const labelKey = runeStatLabelKey(rune.stat)
        addLog(t('optimizer_log_rune', { value: rune.value, stat: labelKey ? t(labelKey) : rune.stat, slot: t(SLOT_LABEL_KEY[slot]) }), 'muted')
        runesLogged++
      }
    }
    if (next.meetsRequired && !prev.meetsRequired) {
      addLog(t('optimizer_log_all_met'), 'good')
      milestone = t('optimizer_history_all_met')
    }
    return milestone
  }

  function onReport(index: number, report: ForgeReport, emigrants?: Equipped[]) {
    reportsRef.current[index] = report
    // Ring migration: each Worker's emigrants go to the next live one (the
    // search Workers only: the polisher sends nothing back).
    if (emigrants?.length) {
      const n = searchCountRef.current
      for (let k = 1; k < n; k++) {
        const next = (index + k) % n
        if (deadRef.current.has(next)) continue
        workersRef.current[next].postMessage({ type: 'inject', builds: emigrants })
        break
      }
    }
    if (flushRef.current != null) return
    const wait = UI_EVERY_MS - (performance.now() - lastFlushRef.current)
    if (wait <= 0) flushReports()
    else flushRef.current = setTimeout(flushReports, wait)
  }

  // Redraws the search from the latest report of every Worker, on top of
  // the best builds the run already found.
  function flushReports() {
    flushRef.current = null
    if (finishingRef.current) return
    lastFlushRef.current = performance.now()
    const ranked = rankKept(keepBest(keptRef.current, reportsRef.current))
    setResults(ranked.map(r => r.result))
    feedPolisher()
    const generation = Math.max(...reportsRef.current.map(r => r?.generation ?? 0))
    generationRef.current = generation
    setStrikes(reportsRef.current.reduce((sum, r) => sum + (r?.evaluations ?? 0), 0))

    // Workers deliberately do not share each new best right away: that
    // pulled every island into the first good basin found. They only trade
    // pieces through the slow ring migration below.
    const top = ranked[0]
    const prevTop = bestRef.current.top
    if (top && ranksAbove(top.result, prevTop)) {
      bestRef.current = { top: top.result, generation }
      setBurst(b => b + 1)
      const milestone = narrate(top.result)
      setScoreHistory(h => [...(h.length >= SCORE_HISTORY_SIZE ? [h[0], ...h.slice(-(SCORE_HISTORY_SIZE - 2))] : h), {
        t: (performance.now() - startRef.current) / 1000,
        score: top.result.score,
        milestone,
      }])
      const last = plateauRef.current.score
      const significant = !Number.isFinite(last)
        || (prevTop != null && goalTier(top.result) > goalTier(prevTop))
        || (last < 0 && top.result.score >= 0)
        || top.result.score - last >= Math.max(1, Math.abs(last) * PLATEAU_GAIN)
      if (significant) plateauRef.current = { score: top.result.score, at: performance.now() }
    }
    coolDown(top ? !top.result.meetsRequired : true)
  }

  // Turbo: the search Workers' best builds the polisher has not seen yet.
  function feedPolisher() {
    const p = polishRef.current
    if (p < 0 || !polishReadyRef.current || deadRef.current.has(p)) return
    const fresh = mergeResults(reportsRef.current.slice(0, searchCountRef.current))
      .slice(0, 3)
      .filter(r => {
        const fp = fingerprint(r.result)
        if (fedRef.current.has(fp)) return false
        fedRef.current.add(fp)
        return true
      })
    if (fresh.length) workersRef.current[p].postMessage({ type: 'inject', builds: fresh.map(r => r.result.equipped) })
  }

  // Seconds since the last significant gain decide when the forge settles.
  // A minimum still missing gives it longer, but it does stop: those
  // orders used to run to the hard limit long after their best piece.
  function coolDown(missing: boolean) {
    const preset = presetRef.current
    const stall = (performance.now() - plateauRef.current.at) / 1000
    const eternal = !Number.isFinite(preset.stallSec)
    const limit = eternal ? ETERNAL_HEAT_SCALE : preset.stallSec * (missing ? MISSING_STALL_FACTOR : 1)
    setHeat(Math.max(0, 1 - stall / limit))
    setSettled(eternal && !missing && stall >= ETERNAL_HEAT_SCALE)
    if (!eternal && stall >= limit) finishForging()
  }

  function finishForging() {
    if (finishingRef.current || liveWorkers().length === 0) return
    finishingRef.current = true
    if (flushRef.current != null) clearTimeout(flushRef.current)
    flushRef.current = null
    setTempering(true)
    addLog(t('optimizer_log_tempering'), 'fire')
    temperedRef.current = new Set()
    workersRef.current.forEach((w, i) => { if (!deadRef.current.has(i)) w.postMessage({ type: 'finish', temperMs: presetRef.current.temperMs }) })
  }

  function onTempered(index: number, report: ForgeReport) {
    reportsRef.current[index] = report
    temperedRef.current.add(index)
    maybeForged()
  }

  // Done once every live Worker has tempered its share.
  function maybeForged() {
    const waiting = workersRef.current.some((_, i) => !deadRef.current.has(i) && !temperedRef.current.has(i))
    if (waiting) return
    completeForging()
  }

  function completeForging() {
    let forged = rankKept(keepBest(keptRef.current, reportsRef.current)).map(r => r.result)
    // Counted before the Workers go: terminating them drops their reports.
    let tried = reportsRef.current.reduce((sum, r) => sum + (r?.evaluations ?? 0), 0)
    terminateWorkers()
    setTempering(false)

    const auto = autoRef.current
    if (auto) {
      // Kept as real items: the next pass's Dracorune catalog names its copies anew.
      forged = forged.map(realResult)
      const step = autoStep(auto.run, forged, rotationFor)
      auto.tried += tried
      if (!step.done) {
        auto.run = step.run
        auto.entries = rotationEntries(step.rotation, forgedSheet(forged[0]), config.damage.buffs)
        setAutoPass({ pass: step.run.pass, max: AUTO_PASSES })
        lightForge(forged, false, true)
        return
      }
      stopAuto()
      forged = step.best.results
      tried = auto.tried
      setAutoRotation(step.best.rotation)
      addLog(t('fg_auto_log_done', { count: step.run.passes.length }), 'good')
    }

    setResults(forged)
    setPhase('forged')
    playForgeDone()
    rememberForge(forged, tried)
    void finishForgeRun(runRef.current, {
      allMet:  forged[0]?.meetsRequired ?? false,
      seconds: (spentRef.current + performance.now() - startRef.current) / 1000,
    })
  }

  // Keeps the run's best candidates so the player can come back to them
  // without forging again. Stored as real items (Dracorunes mapped back).
  function rememberForge(forged: BuildResult[], tried: number) {
    if (!forged.length || !selectedClass) {
      setRunId(null)
      return
    }
    // The kept pieces as the planner has them: it cannot change during a forge.
    const build = useBuildStore.getState()
    const kept: Partial<Record<SlotId, PieceSetup>> = {}
    for (const slot of config.lockedSlots) {
      const itemId = build.equipped[slot], draco = useDracorunes.getState().applied[slot]
      if (itemId == null) continue
      kept[slot] = {
        runes: build.runes[slot] ?? {}, name: build.forjamagoNames[slot] ?? '', transform: build.weaponTransforms[slot] ?? null,
        ...(draco?.itemId === itemId ? { dracorune: draco.rune } : {}),
      }
    }
    const entry = snapshotForge({
      results: topCandidates(forged, candidateCountRef.current).map(realResult),
      config: ownOrder,
      selectedClass,
      level,
      counted: countedPassivesRef.current,
      kept,
      seconds: (spentRef.current + performance.now() - startRef.current) / 1000,
      tried,
    })
    const next = withForge(recentRef.current, entry)
    setRecent(next)
    setRunId(entry.id)
    writeRecentForges(next)
  }

  /** Shows a recent forge's candidates again, with its order, without forging. */
  function openRecent(id: string) {
    const entry = recent.find(f => f.id === id)
    const restored = entry && restoreForge(entry, itemsById)
    if (!entry || !restored) return
    terminateWorkers()
    stopAuto()
    setAutoRotation(null)
    setError(null)
    const own = new Set(damageCatalog.map(s => s.spell.id))
    const { damage } = restored.config
    // Until this class's spells load, its current picks cannot be told from
    // the other classes', and the forge must come back with its own.
    setConfig(c => {
      const spells = [...new Set([...damage.spells, ...(own.size ? c.damage.spells.filter(id => !own.has(id)) : [])])]
      return { ...restored.config, damage: withCasts({ ...damage, spells }, { ...(own.size ? Object.fromEntries(Object.entries(c.damage.casts ?? {}).filter(([id]) => !own.has(Number(id)))) : {}), ...damage.casts }) }
    })
    const active = new Set(restored.config.stats.filter(isActive).map(s => s.stat))
    setExpandedGroups(open => new Set([...open, ...STAT_GROUPS.filter(g => g.statKeys.some(k => active.has(k))).map(g => g.key)]))
    countedPassivesRef.current = restored.counted
    dracoVariantsRef.current = new Map()
    setResults(restored.results)
    setRunId(entry.id)
    setReopened({ at: entry.at, level: restored.level, kept: restored.kept })
    setPhase('forged')
  }

  function removeRecent(id: string) {
    const index = recentRef.current.findIndex(f => f.id === id)
    if (index < 0) return
    removedRef.current = { entry: recentRef.current[index], index, wasRun: runId === id }
    const next = recentRef.current.filter(f => f.id !== id)
    setRecent(next)
    if (runId === id) setRunId(null)
    writeRecentForges(next)
  }

  /** Puts the last deleted forge back in its place (once). */
  function undoRemoveRecent() {
    const removed = removedRef.current
    if (!removed) return
    removedRef.current = null
    const rest = recentRef.current.filter(f => f.id !== removed.entry.id)
    const next = [...rest.slice(0, removed.index), removed.entry, ...rest.slice(removed.index)].slice(0, RECENT_RUNS)
    setRecent(next)
    if (removed.wasRun) setRunId(removed.entry.id)
    writeRecentForges(next)
  }

  // Every live Worker built its engine: the search starts, and with it the
  // clock and the stall timer.
  function startIfReady() {
    const live = searchWorkers()
    if (searchingRef.current || catalogPendingRef.current || !live.length || readyRef.current < live.length) return
    searchingRef.current = true
    setPrep(null)
    startRef.current = performance.now()
    plateauRef.current = { ...plateauRef.current, at: startRef.current }
    live.forEach(w => w.postMessage({ type: 'run' }))
  }

  // A Worker that crashed (a page-killed thread, a failed engine): the forge
  // goes on with the others and keeps what that one had found. Only when none
  // is left, or the one preparing the Dracorune catalog dies first, it stops.
  function loseWorker(index: number, reason: string) {
    if (deadRef.current.has(index) || !workersRef.current[index]) return
    deadRef.current.add(index)
    workersRef.current[index].terminate()
    // Without its polisher the forge is the same search as without turbo.
    if (index === polishRef.current) {
      if (finishingRef.current) maybeForged()
      return
    }
    const live = searchWorkers().length
    // A relight that fails before its first report still has the builds it kept.
    const reported = reportsRef.current.some(r => r?.results.length)
    if (!live || (!searchingRef.current && index === 0 && catalogPendingRef.current)) {
      if (!reported) setError(t(reason === 'wasm-unavailable' ? 'optimizer_wasm_unavailable' : 'fg_engine_stopped'))
      if (reported || keptRef.current.size > 0) {
        finishingRef.current = true
        setTempering(false)
        completeForging()
        return
      }
      terminateWorkers()
      setPhase('order')
      return
    }
    addLog(t('fg_log_worker_lost', { n: live }), 'muted')
    if (finishingRef.current) maybeForged()
    else startIfReady()
  }

  function stoke() {
    if (!bellowsReady || finishingRef.current) return
    searchWorkers().forEach(w => w.postMessage({ type: 'stoke' }))
    bestRef.current = { ...bestRef.current, generation: generationRef.current }
    plateauRef.current = { ...plateauRef.current, at: performance.now() }
    setSettled(false)
    setHeat(1)
    setBurst(b => b + 1)
    addLog(t('optimizer_log_stoked'), 'fire')
    setBellowsReady(false)
  }

  // With its best piece's stats and AP, the rotation of the class's spells, Weapon
  // Skill and the piece's weapon that deals the most this turn.
  function rotationFor(result: BuildResult): Rotation | null {
    const worn = realResult(result).equipped
    const common = (spellData.get('common')?.spells ?? []).filter(s => s.id === WEAPON_SKILL_ID)
    const effects = equippedSpellEffects(worn, id => itemsById.get(id))
    const weaponId = worn.weapon
    const item = weaponId != null ? itemsById.get(weaponId) : undefined
    const transform = weaponId != null && weaponId === equipped.weapon ? useBuildStore.getState().weaponTransforms.weapon ?? null : null
    const weapon = item ? weaponDamageSpell(item, transform) : null
    const spells = [...rotationSpells([...(classSpells ?? []), ...common], level, effects), ...(weapon ? [weapon] : [])]
    const stats = forgedSheet(result)
    return bestRotations(spells, stats, config.damage.hit, { ap: stats.ap, limit: 1, buffs: config.damage.buffs, resistances })[0] ?? null
  }

  // `from`: the builds to start from (reforge, or `repick` when a piece was
  // pinned or vetoed during the search); none starts from scratch. `autoNext`:
  // the automatic combo's next pass, seeded with the last pass's builds but
  // ranking only its own (their scores measure another combo).
  function lightForge(from: BuildResult[] = [], repick = false, autoNext = false) {
    if (!selectedClass) { setError(t('optimizer_no_class')); return }
    if (!equipment || !sets) { setError(t('fg_data_missing')); return }
    if (config.damage.on && !damageChosen.length) { setError(t(classSpells ? 'fg_damage_no_spells' : 'fg_damage_loading')); return }
    if (!config.damage.on && !config.stats.some(isActive)) { setError(t('optimizer_no_stats')); return }
    if (ALL_SLOTS.every(s => config.lockedSlots.has(s))) { setError(t('optimizer_no_slots')); return }
    if (placements.some(p => p.status === 'no_slot' || p.status === 'prysmaradite')) { setError(t('optimizer_items_conflicts')); return }
    setError(null)
    terminateWorkers()
    setReopened(null)
    if (!repick && !autoNext) {
      autoRef.current = config.damage.on && config.damage.auto ? { run: { pass: 1, passes: [] }, entries: null, tried: 0 } : null
      setAutoPass(autoRef.current ? { pass: 1, max: AUTO_PASSES } : null)
      setAutoRotation(null)
    }
    const autoEntries = autoRef.current?.entries ?? null
    // Until it ends, this search is no stored run to mark a loaded candidate on.
    setRunId(null)
    litPicksRef.current = { required, banned }
    if (!repick && !autoNext) track('forge_run', { intensity: config.intensity })

    const preset = forgeSettings(config)
    presetRef.current = preset
    const count = preset.threads
    const polish = turbo && turboAvailable(count) ? count : -1
    const total = polish < 0 ? count : count + 1
    polishRef.current = polish
    searchCountRef.current = count
    fedRef.current = new Set()
    polishReadyRef.current = false
    const picks = withLegendaryBans(config, { required: placements.filter(p => p.status === 'placed').map(p => p.id), banned }, equipment)
    // Resolved once per forge; the engine folds them into each item's stats.
    const excludedIds = new Set(config.passiveExcluded)
    const passiveEffects = passiveMode === 'off' ? [] : forgePassiveEffects(passiveState, excludedIds)
    // Pet bonuses picked under Pets/Petsmounts passives: the engine tries each
    // on every build wearing a Pet or Petsmount and keeps the best one.
    const petBonuses = passiveMode === 'off' ? [] : petBonusWire(config.companionBonusCandidates)
    countedPassivesRef.current = new Set(passiveEffects.map(p => p.id))
    const damage = !config.damage.on ? null
      : autoEntries ? entriesWire(autoEntries, config.damage.hit, played, currentStats, resistances)
        : damageWire(damageChosen, config.damage.hit, played, currentStats, config.damage.casts, resistances)
    // The engine reads the runes of the kept pieces only: the others are its to pick.
    const keptRunes = Object.fromEntries(Object.entries(countedRunes(runes, slot => config.lockedSlots.has(slot as SlotId) && itemsById.has(equipped[slot as SlotId] ?? -1))).map(([slot, map]) => [slot, flattenRunes(map)]))
    const wire = { ...toWireConfig(config, Math.max(ISLANDS_PER_WORKER, Math.ceil(MIN_TOTAL_ISLANDS / count)), level, picks, passiveEffects, damage), exo: exosLeft(config.exo, keptRunes), petBonuses }
    const base = { selectedClass, level, allocated, scrolled, equipped, runes: keptRunes }
    // Dofus 3.8 Dracorunas: inert until the gate opens. The first Worker
    // expands the catalog with synthetic forged variants (work kept off this
    // thread) and sends it back with which real item each is; the others
    // start from that copy. The same order forged again reuses it.
    const applied = useDracorunes.getState().applied
    // No Dracorune family left to try searches like Dracorunes off.
    const draco = dracoforgeGateOpen() && config.dracorunes && config.dracoruneKinds.length ? { applied, kinds: config.dracoruneKinds } : null
    // Without Dracorunes to look for, the rest of the 3.8 rules still apply:
    // cheap enough to work out here.
    const plain = !draco && dracoforgeGateOpen() ? prepareDracoCatalog(wire, equipment, sets, base, applied, []) : { config: wire, items: limitTranscendence(equipment, wire), sets, base, variants: new Map() as DracoVariants }
    // Pins and vetoes stay out of the key: the engine applies them itself, so
    // one catalog serves every pick (a pick on the anvil relights at once).
    const dracoKey = draco ? JSON.stringify({ wire: { ...wire, requiredItems: [], bannedItems: [] }, base, applied: draco.applied, kinds: draco.kinds }) : ''
    const enginePicks = { requiredItems: wire.requiredItems, bannedItems: wire.bannedItems }
    const kept = preparedRef.current
    const cached = draco && kept && kept.key === dracoKey && kept.equipment === equipment && kept.sets === sets ? kept : null
    // Read as real items before the catalog that names their copies changes.
    const starts = from.map(realResult)
    const pins = placements.flatMap(p => (p.status === 'placed' && p.slot ? [{ id: p.id, slot: p.slot }] : []))
    const seedsFor = (variants: DracoVariants) => wearVariants(starts, variants).map(e => seedWithPins(e, pins, id => variants.get(id)?.itemId ?? id))
    const catalogKey = draco ? dracoKey : JSON.stringify([[...config.lockedSlots], equipped, base.runes, applied])
    const sameIds = catalogKey === catalogKeyRef.current && (!draco || cached != null)
    catalogKeyRef.current = catalogKey
    dracoVariantsRef.current = draco ? cached?.variants ?? new Map() : plain.variants
    let seedBuilds = seedsFor(dracoVariantsRef.current)
    setPrep(draco && !cached ? 0 : null)
    reportsRef.current = Array(total).fill(null)
    readyRef.current = 0
    lastFlushRef.current = -Infinity
    catalogPendingRef.current = Boolean(draco && !cached)
    setSettled(false)
    generationRef.current = 0
    finishingRef.current = false
    spentRef.current = repick || autoNext ? spentRef.current + performance.now() - startRef.current : 0
    startRef.current = performance.now()
    signalRef.current = startRef.current
    // Usage stats only (shown on Explore); never blocks the forge. A relight
    // goes on with the same use of it.
    if (!repick && !autoNext) {
      runRef.current = startForgeRun({
        intensity:     statsIntensity(config),
        transcendence: config.transcendence,
        requirements:  config.stats.filter(r => r.minimum > 0).length,
      })
    }
    // A relight or a reforge keeps what was found that still fits the picks,
    // so its best build never gets worse. A kept slot's piece stays whatever
    // the vetoes say, as in the engine. A reopened forge only gives the
    // builds to start from: the planner may have changed since.
    const keeps = !autoNext && (repick || reopenedAt == null)
    const bannedIds = new Set(picks.banned)
    const stillFit = keeps ? from.filter((_, i) => {
      const worn = Object.entries(starts[i].equipped) as [SlotId, number][]
      // Without its catalog, a converted piece's id means nothing.
      return (sameIds || !converted(starts[i])) && picks.required.every(id => worn.some(([, w]) => w === id)) && !worn.some(([slot, id]) => bannedIds.has(id) && !config.lockedSlots.has(slot))
    }) : []
    setResults(stillFit)
    keptRef.current = new Map(stillFit.map(r => [fingerprint(r), { result: r, worker: -1 }]))
    // The search goes on from the best build the anvil kept: only a better
    // one counts as progress, and the chart starts from it, so it never says
    // it is waiting for a first build while one is on screen.
    const keptTop = stillFit[0] ?? null
    bestRef.current = { top: keptTop, generation: 0 }
    prevBestRef.current = keptTop
    plateauRef.current = { score: keptTop?.score ?? -Infinity, at: performance.now() }
    setHeat(1)
    setElapsed(0)
    setStrikes(0)
    setBurst(0)
    setBellowsReady(true)
    setTempering(false)
    if (!autoNext) setLog([])
    setScoreHistory(keptTop ? [{ t: 0, score: keptTop.score, milestone: null }] : [])
    const pass = autoRef.current?.run.pass
    if (autoNext && pass) addLog(t('fg_auto_log_pass', { pass, max: AUTO_PASSES }), 'fire')
    else addLog(t(repick ? (keptTop ? 'fg_log_repicked' : 'fg_log_repicked_fresh') : from.length ? 'optimizer_log_relit' : 'optimizer_log_lit'), 'fire')
    if (!repick && !autoNext && autoRef.current) addLog(t('fg_auto_log_start', { max: AUTO_PASSES }), 'muted')
    if (passiveEffects.length) addLog(t(`optimizer_log_passives_${passiveMode}`, { n: passiveEffects.length }), 'muted')
    if (polish >= 0) addLog(t('fg_log_turbo'), 'muted')
    if (damage && !autoEntries) addLog(t(`fg_damage_log_${config.damage.hit}`, { count: damageChosen.length }), 'muted')
    if (petBonuses.length) addLog(t('fg_log_pet_bonuses', { count: config.companionBonusCandidates.length }), 'muted')
    if (cached) addLog(t('fg_log_dracorunes_ready', { n: cached.variants.size.toLocaleString(i18n.language) }), 'muted')
    else if (draco) addLog(t('fg_log_preparing_dracorunes'), 'muted')
    const seeds = Array.from({ length: total }, () => crypto.getRandomValues(new Uint32Array(1))[0])
    const team: Worker[] = []
    const roleOf = (i: number) => (i === polish ? 'polish' : 'search')

    for (let i = 0; i < total; i++) {
      const worker = new Worker(new URL('../../workers/optimizer.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent) => {
        signalRef.current = performance.now()
        const msg = e.data as { type: string; report?: ForgeReport; emigrants?: Equipped[]; variants?: DracoVariants; catalog?: Blob | string; done?: number; total?: number }
        if (msg.type === 'progress' && msg.total) {
          setPrep(msg.done! / msg.total)
        } else if (msg.type === 'prepared' && msg.catalog != null && msg.variants) {
          preparedRef.current = { key: dracoKey, equipment, sets, catalog: msg.catalog, variants: msg.variants }
          dracoVariantsRef.current = msg.variants
          setPrep(1)
          addLog(t('fg_log_dracorunes_ready', { n: msg.variants.size.toLocaleString(i18n.language) }), 'muted')
          addLog(t('fg_log_engine_starting'), 'muted')
          catalogPendingRef.current = false
          // This Worker began with the plain pieces: now their converted
          // copies have ids, it gets the same builds as the others.
          if (starts.some(converted)) {
            seedBuilds = seedsFor(msg.variants)
            worker.postMessage({ type: 'inject', builds: seedBuilds })
          }
          team.slice(1).forEach((w, j) => { if (!deadRef.current.has(j + 1)) w.postMessage({ type: 'init', prepared: msg.catalog, seed: seeds[j + 1], seedBuilds, picks: enginePicks, role: roleOf(j + 1) }) })
        } else if (msg.type === 'ready') {
          // The polisher starts on its own: the search never waits for it.
          if (i === polish) {
            polishReadyRef.current = true
            worker.postMessage({ type: 'run' })
          } else {
            readyRef.current++
            startIfReady()
          }
        } else if (msg.type === 'report' && msg.report) {
          if (!finishingRef.current) onReport(i, msg.report, msg.emigrants)
        } else if (msg.type === 'tempered' && msg.report) {
          onTempered(i, msg.report)
        } else if (msg.type === 'error') {
          loseWorker(i, (msg as { message?: string }).message ?? '')
        }
      }
      worker.onerror = (e: ErrorEvent) => { e.preventDefault(); loseWorker(i, 'crashed') }
      worker.onmessageerror = () => loseWorker(i, 'crashed')
      const seed = seeds[i]
      const role = roleOf(i)
      if (cached) worker.postMessage({ type: 'init', prepared: cached.catalog, seed, seedBuilds, picks: enginePicks, role })
      else if (!draco) worker.postMessage({ type: 'init', config: plain.config, items: plain.items, sets: plain.sets, base: plain.base, seed, seedBuilds, role })
      // The others wait for the first Worker's catalog ('prepared' above).
      else if (i === 0) worker.postMessage({ type: 'init', config: wire, items: equipment, sets, base, seed, seedBuilds, draco })
      team.push(worker)
      workersRef.current.push(worker)
    }
    setPhase('forging')
  }

  function extinguish() {
    terminateWorkers()
    stopAuto()
    setPhase('order')
  }

  // Dofus 3.8 Dracorunas: maps the search's synthetic forged-item ids back
  // to the real items and stages which Dracorune made each one (inert when
  // dracoVariantsRef is empty, pre-gate). The result cards and loadBuild both
  // go through it, so a card shows what loading it applies.
  function realResult(rawResult: BuildResult): DracoBuildResult {
    // A reopened forge's results are stored already mapped back.
    if ('dracorunes' in rawResult) return rawResult as DracoBuildResult
    return dracoVariantsRef.current.size ? normalizeDracoResult(rawResult, dracoVariantsRef.current) : rawResult
  }

  /** The passive settings the order counted for a build's pieces; none when it counts no passives. */
  function countedPassives(result: BuildResult) {
    return passiveMode === 'off' ? undefined : passiveStateFor(
      passiveState,
      Object.values(result.equipped),
      new Set(config.passiveExcluded),
      sets ?? [],
    )
  }

  /** What combat passives add to a build's sheet, its pet's bonus included. */
  function passivesOf(rawResult: BuildResult): PassiveBonus {
    const result = realResult(rawResult)
    const total = passiveBonus(Object.values(result.equipped), countedPassives(result) ?? {}, sets ?? [])
    for (const [k, v] of Object.entries(legendaryStatBonus(result.petBonus ?? null)) as [PassiveStat, number][]) total[k] = (total[k] ?? 0) + v
    return total
  }

  function loadBuild(rawResult: BuildResult) {
    const result = realResult(rawResult)
    // Combat-only effects travel to the planner even though they do not
    // contribute to the order's stat goals. Explicit zeros clear old settings.
    const passives = countedPassives(result)
    // With bonuses to try, a build that reports none goes without: the planner
    // must not keep the one its pet had before.
    const triedPetBonus = passiveMode !== 'off' && petBonusWire(config.companionBonusCandidates).length > 0
    loadForgeResult(triedPetBonus ? { ...result, petBonus: result.petBonus ?? null } : result, config.lockedSlots, passives, reopened)
    // Marks which candidate went into the planner, for when the player comes back.
    const index = topCandidates(results).indexOf(rawResult)
    if (runId && index >= 0) {
      const next = recentRef.current.map(f => (f.id === runId ? { ...f, ap: index } : f))
      setRecent(next)
      writeRecentForges(next)
    }
    handleClose()
  }

  // A shared order replaces this one, and with its build the character and
  // the locked pieces too. Returns how to go back to what was here before.
  function applyOrder(order: SharedOrder): () => void {
    const prevConfig = latestConfigRef.current
    const { required: prevRequired, banned: prevBanned } = useForgePicks.getState()
    const build = useBuildStore.getState()
    const prevBuild = order.build && build.selectedClass ? buildSnapshotFromState(build) : null
    const next = order.build ? order.config : { ...order.config, lockedSlots: prevConfig.lockedSlots }
    setConfig(next)
    setEmptiedFor(null)
    useForgePicks.setState(order.picks)
    if (order.build) replaceBuild(() => build.applySnapshot(order.build!))
    const active = new Set(next.stats.filter(isActive).map(s => s.stat))
    setExpandedGroups(open => new Set([...open, ...STAT_GROUPS.filter(g => g.statKeys.some(k => active.has(k))).map(g => g.key)]))
    return () => {
      setConfig(prevConfig)
      useForgePicks.setState({ required: prevRequired, banned: prevBanned })
      if (prevBuild) replaceBuild(() => {
        build.applySnapshot(prevBuild)
        build.setLinkedBuildId(build.linkedBuildId)
        build.setForkOf(build.forkOf)
      })
    }
  }

  const activeSlots = ALL_SLOTS.length - config.lockedSlots.size
  const pinnedSlots = new Map(placements.filter(p => p.status === 'placed' && p.slot).map(p => [p.slot!, p.item?.name ?? '']))
  const activeReqs = config.stats.filter(isActive).sort((a, b) => goalOrder(a.stat) - goalOrder(b.stat))
  // Recent forges the player can reopen: this class's, with every piece in the loaded catalog.
  const recentForges = useMemo(
    () => (equipment ? recent.filter(f => f.cls === selectedClass && forgeResolvable(f, itemsById)) : []),
    [recent, equipment, itemsById, selectedClass],
  )
  // The magesmithy the cards show on kept pieces: the planner's, or what a
  // reopened forge's piece carried when the planner wears another one now.
  const cardRunes = useMemo(() => {
    const worn = reopened && results[0]?.equipped
    if (!worn) return runes
    const changed = [...config.lockedSlots].filter(s => worn[s] !== equipped[s])
    return { ...runes, ...Object.fromEntries(changed.map(s => [s, reopened.kept[s]?.runes ?? {}])) }
  }, [reopened, results, runes, equipped, config.lockedSlots])
  const runEntry = recent.find(f => f.id === runId)
  const appliedIndex = runEntry?.ap ?? null
  // What the search on screen spent: the stored run's numbers, or the live
  // counters while a fresh run is not stored (no class, nothing forged).
  const forgeEffort = runEntry ? recentEffort(runEntry) : reopenedAt == null ? { seconds: elapsed, tried: strikes } : { seconds: null, tried: null }


  return {
    selectedClass,
    phase,
    setPhase,
    config,
    setConfig,
    ownOrder,
    results,
    heat,
    tempering,
    elapsed,
    strikes,
    burst,
    log,
    scoreHistory,
    prep,
    autoPass,
    autoRotation,
    turbo,
    setTurbo,
    candidateCount,
    setCandidateCount,
    bellowsReady,
    settled,
    error,
    showSlots,
    setShowSlots,
    expandedGroups,
    toggleGroup,
    updateReq,
    toggleSlot,
    lightForge,
    extinguish,
    loadBuild,
    passivesOf,
    applyOrder,
    recentForges,
    openRecent,
    removeRecent,
    undoRemoveRecent,
    reopenedAt,
    // The level loading a reopened forge sets, when the character has another.
    reopenedLevel: reopened && reopened.level !== level ? reopened.level : null,
    appliedIndex,
    forgeEffort,
    stoke,
    finishForging,
    handleClose,
    activeSlots,
    pinnedSlots,
    activeReqs,
    placements,
    required,
    banned,
    pinItem,
    banItem,
    releaseItem,
    countedPassivesRef,
    equipment,
    sets,
    runes: cardRunes,
    level,
    scrolled,
    equipped,
    plannerPassives,
    itemsById,
    realResult,
    damageCatalog,
    damageChosen,
    setDamage,
    pickSpells,
    setCasts,
    currentStats,
    playedElements: played,
    spellsLoaded: classSpells != null,
  }
}

export type Forge = ReturnType<typeof useForge>
