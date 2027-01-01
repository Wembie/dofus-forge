import { DAMAGE_ELEMENTS } from './forgeDamage.ts'
import type { TargetResistances } from '@/features/spells/spellDamage.ts'
import { ALL_SLOTS, type SlotId } from '@/engine/slots.ts'
import type { OptimizerConfig, ForgeRequirement, ForgeIntensity, ForgeCustom, OptimizerStatKey, DofusKind, ProLine, ForgeDamage, DracoruneKind } from './types.ts'
import { OPTIMIZER_STATS, leyPreset, suggestedCap, unitValue } from './statList.ts'
import { sanitizeOverrides, PASSIVE_MODES, sanitizeExcluded, sanitizeLegendaryCandidates, type PassiveEffects } from './forgePassives.ts'
import type { AppItem } from '@/data/loaders.ts'
import { TRANSCENDENCE } from '@/features/equipment/transcendence.ts'

export const STORAGE_KEY = 'dofus-forge:optimizer-config'
export const MAX_LEVEL = 200
/** The highest minimum or cap, and the highest ley, an order takes: the fields and a saved order share them. */
export const MAX_GOAL = 100000
export const MAX_LEY = 10000
// Room for the spells of every class (about 900): the saved list keeps each one's picks.
const MAX_SPELLS = 2000
// Loose bound for saved counts: the spell's own casts per turn caps them once it loads.
const MAX_CASTS = 20
const INTENSITIES: ForgeIntensity[] = ['quick', 'standard', 'master', 'eternal', 'custom']
// Choices the Advanced settings offer (a hard limit of 0 means none).
export const CUSTOM_CAPS = [30, 60, 90, 120, 180, 300, 480, 0] as const
export const CUSTOM_STALLS = [5, 10, 15, 20, 30, 45, 60, 90] as const
const DEFAULT_CUSTOM: ForgeCustom = { threads: 4, capSec: 120, stallSec: 20 }
function sanitizeCustom(raw: unknown): ForgeCustom {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const pick = <T extends number>(v: unknown, list: readonly T[], fallback: T): T => (list as readonly unknown[]).includes(v) ? (v as T) : fallback
  return {
    threads:  intIn(r.threads, 1, 32, DEFAULT_CUSTOM.threads),
    capSec:   pick(r.capSec, CUSTOM_CAPS, 120),
    stallSec: pick(r.stallSec, CUSTOM_STALLS, 20),
  }
}
export const DOFUS_KINDS: DofusKind[] = ['Trophy', 'Prysmaradite', 'Dofus']

// Default budget: 5% elemental resistance or 2% damage / melee-ranged resistance.
export const PRO_WEIGHT = 30
export const PRO_CAP_MAX = 5
export const PRO_LINES: { id: ProLine; stats: OptimizerStatKey[]; weight: number }[] = [
  { id: 'resElemental',        stats: ['neutralResPercent', 'earthResPercent', 'fireResPercent', 'waterResPercent', 'airResPercent'], weight: 6 },
  { id: 'meleeResistPercent',  stats: ['meleeResistPercent'],  weight: 15 },
  { id: 'rangedResistPercent', stats: ['rangedResistPercent'], weight: 15 },
  { id: 'spellDamagePercent',  stats: ['spellDamagePercent'],  weight: 15 },
  { id: 'weaponDamagePercent', stats: ['weaponDamagePercent'], weight: 15 },
  { id: 'meleeDamagePercent',  stats: ['meleeDamagePercent'],  weight: 15 },
  { id: 'rangedDamagePercent', stats: ['rangedDamagePercent'], weight: 15 },
]
const PRO_LINE_IDS = PRO_LINES.map(l => l.id)
/** Default cap for a line weighing `lineWeight` per point. */
export const proValue = (lineWeight: number) => Math.floor(PRO_WEIGHT / lineWeight)
function sanitizeProCaps(raw: unknown): Partial<Record<ProLine, number>> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Partial<Record<ProLine, number>> = {}
  for (const id of PRO_LINE_IDS) {
    const v = (raw as Record<string, unknown>)[id]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 1) out[id] = Math.min(PRO_CAP_MAX, Math.floor(v))
  }
  return out
}
function sanitizeProLines(raw: unknown): ProLine[] {
  return Array.isArray(raw) ? PRO_LINE_IDS.filter(id => raw.includes(id)) : [...PRO_LINE_IDS]
}
const intIn = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : fallback

const DAMAGE_HIT_KEYS: ForgeDamage['hit'][] = ['normal', 'crit', 'expected']
export const defaultDamage = (): ForgeDamage => ({ on: false, hit: 'expected', spells: [] })

export function damagePassiveMode({ damage, passives }: OptimizerConfig) {
  if (!damage.on || damage.passives === undefined) return passives
  return damage.passives ? (passives === 'off' ? 'max' : passives) : 'off'
}

export function targetResistances(damage: ForgeDamage) {
  return damage.useResistances ? damage.resistances : undefined
}

function sanitizeResistances(raw: unknown): TargetResistances | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const resistances: TargetResistances = {}
  for (const element of DAMAGE_ELEMENTS) {
    const entry = (raw as Record<string, unknown>)[element]
    if (!entry || typeof entry !== 'object') continue
    const { fixed, percent } = entry as Record<string, unknown>
    const res = { fixed: intIn(fixed, 0, MAX_GOAL, 0), percent: intIn(percent, -100, 100, 0) }
    if (res.fixed || res.percent) resistances[element] = res
  }
  return Object.keys(resistances).length ? resistances : undefined
}

export function sanitizeDamage(raw: unknown): ForgeDamage {
  const d = defaultDamage()
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return d
  const r = raw as Record<string, unknown>
  const spells = Array.isArray(r.spells) ? [...new Set(r.spells.filter((id): id is number => Number.isInteger(id) && id > 0))].slice(0, MAX_SPELLS) : d.spells
  const casts = sanitizeCasts(r.casts, spells)
  const resistances = sanitizeResistances(r.resistances)
  return {
    on:     r.on === true,
    hit:    DAMAGE_HIT_KEYS.includes(r.hit as ForgeDamage['hit']) ? r.hit as ForgeDamage['hit'] : d.hit,
    spells,
    ...(casts ? { casts } : {}),
    ...(typeof r.passives === 'boolean' ? { passives: r.passives } : {}),
    ...(r.buffs === false ? { buffs: false } : {}),
    ...(r.useResistances === true ? { useResistances: true } : {}),
    ...(resistances ? { resistances } : {}),
    ...(r.auto === true ? { auto: true } : {}),
  }
}

/** The order's spells with the counts that still apply to them. */
export function withCasts(damage: ForgeDamage, casts: unknown): ForgeDamage {
  const { casts: _old, ...rest } = damage
  const kept = sanitizeCasts(casts, damage.spells)
  return kept ? { ...rest, casts: kept } : rest
}

/** Counts above one of the chosen spells, in their order; undefined when every spell is cast once. */
export function sanitizeCasts(raw: unknown, spells: number[]): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const r = raw as Record<string, unknown>
  const out: Record<string, number> = {}
  for (const id of spells) {
    const n = intIn(r[id], 1, MAX_CASTS, 1)
    if (n > 1) out[id] = n
  }
  return Object.keys(out).length ? out : undefined
}

export const ALL_DRACORUNE_KINDS: readonly DracoruneKind[] = ['air', 'earth', 'fire', 'water', 'ivory', 'ebony']
/** Every transcendence rune the Forge can place, by the stat name of its table row. */
export const TRANSCENDENCE_STATS: readonly string[] = TRANSCENDENCE.map(r => r.stat)

// A choice saved before the option existed (or anything unreadable) keeps every entry.
function sanitizeChoice<T extends string>(raw: unknown, all: readonly T[]): T[] {
  return Array.isArray(raw) ? all.filter(k => raw.includes(k)) : [...all]
}
export const sanitizeDracoruneKinds = (raw: unknown) => sanitizeChoice(raw, ALL_DRACORUNE_KINDS)
export const sanitizeTranscendenceRunes = (raw: unknown) => sanitizeChoice(raw, TRANSCENDENCE_STATS)

export function sanitizeKinds(raw: unknown): DofusKind[] {
  return Array.isArray(raw) ? DOFUS_KINDS.filter(k => raw.includes(k)) : []
}

export const emptyReq = (stat: OptimizerStatKey): ForgeRequirement => ({ stat, minimum: 0, weight: 0, cap: null, strictCap: false })
// A strict cap alone is an order too: "never more than X".
/** A change in quality with its sign: the first build that meets every minimum
 * can score below one that missed a point. */
export const signed = (value: number, lang: string) => Math.round(value).toLocaleString(lang, { signDisplay: 'always' })

export const isActive = (r: ForgeRequirement) => r.minimum > 0 || r.weight > 0 || (r.strictCap && r.cap != null)
// An empty cap field shows "∞", so a cap of 0 means no cap.
export const normalizeCap = (cap: number | null | undefined): number | null => (cap ? cap : null)

export function clampLevel(v: number | null | undefined, fallback = MAX_LEVEL): number {
  if (v == null || !Number.isFinite(v)) return fallback
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(v)))
}

// Bumped when a forgemagie/scroll default changes, so saves made under the
// previous defaults pick up the new ones once.
export const DEFAULTS_REV = 2

// The minimum (and cap) a goal starts with when the player turns it on,
// e.g. 12 AP: a usual endgame target, for the player to adjust. Keys:
// OPTIMIZER_STATS in statList.ts. `cap` is optional: left out, the goal
// takes the stat's suggested cap (suggestedCap). Power and general Damage
// start at 0 on purpose: a minimum there usually forces worse pieces (see
// fg_power_hint / fg_damage_hint).
const DEFAULT_GOALS: Partial<Record<OptimizerStatKey, { minimum: number; cap?: number }>> = {
  ap: { minimum: 12, cap: 12 },
  mp: { minimum: 6, cap: 6 },
  range: { minimum: 6 },
  summons: { minimum: 6 },
  maxHp: { minimum: 4500 },
  wisdom: { minimum: 300 },
  strength: { minimum: 1250 },
  intelligence: { minimum: 1250 },
  chance: { minimum: 1250 },
  agility: { minimum: 1250 },
  fireDamage: { minimum: 150 },
  earthDamage: { minimum: 150 },
  waterDamage: { minimum: 150 },
  airDamage: { minimum: 150 },
  neutralDamage: { minimum: 150 },
  bestElemDamage: { minimum: 150 },
  critChance: { minimum: 75 },
  critDamage: { minimum: 150 },
  critResistance: { minimum: 100 },
  neutralResFixed: { minimum: 40 },
  earthResFixed: { minimum: 40 },
  fireResFixed: { minimum: 40 },
  waterResFixed: { minimum: 40 },
  airResFixed: { minimum: 40 },
  neutralResPercent: { minimum: 30 },
  earthResPercent: { minimum: 30 },
  fireResPercent: { minimum: 30 },
  waterResPercent: { minimum: 30 },
  airResPercent: { minimum: 30 },
  heals: { minimum: 50 },
  initiative: { minimum: 2000 },
  lock: { minimum: 100 },
  dodge: { minimum: 100 },
  prospecting: { minimum: 200 },
  apReduction: { minimum: 85 },
  mpReduction: { minimum: 85 },
  apParry: { minimum: 85 },
  mpParry: { minimum: 85 },
  pushbackDamage: { minimum: 300 },
  pushbackResist: { minimum: 100 },
  pods: { minimum: 5000 },
}

/** A goal as it starts when the player turns it on: default ley, minimum and cap. */
export function activatedReq(stat: OptimizerStatKey): ForgeRequirement {
  const goal = DEFAULT_GOALS[stat]
  return { stat, minimum: goal?.minimum ?? 0, weight: leyPreset(stat, 2), cap: goal?.cap ?? suggestedCap(stat), strictCap: false }
}

export function makeDefaultConfig(): OptimizerConfig {
  return {
    stats:               OPTIMIZER_STATS.map(s => emptyReq(s.key)),
    exo:                 { ap: true, mp: true, range: true, summons: false, onlyOnRing: true, maxCount: 3 },
    transcendence:       true,
    transcendenceRunes:  [...TRANSCENDENCE_STATS],
    maxLevel:            MAX_LEVEL,
    lockedSlots:         new Set(),
    assumeFullyScrolled: true,
    passives:            'off',
    passiveExcluded:     [],
    passiveOverrides:    {},
    companionBonusCandidates: [],
    intensity:           'standard',
    custom:              { ...DEFAULT_CUSTOM },
    legendary:           true,
    excludedKinds:       [],
    proExo:              false,
    proExoLines:         [...PRO_LINE_IDS],
    proExoCaps:          {},
    proExoMax:           2,
    damage:              defaultDamage(),
    dracorunes:          true,
    dracoruneKinds:      [...ALL_DRACORUNE_KINDS],
  }
}

// Earlier saves: { minVal, weight 1–10 }, { goal, weight, max, absolute } or
// { minimum, importance 0–5, cap, strictCap }.
export function migrateReq(stat: OptimizerStatKey, saved: Record<string, unknown> | undefined): ForgeRequirement {
  if (!saved) return emptyReq(stat)
  const num = (k: string) => (typeof saved[k] === 'number' ? saved[k] as number : 0)
  const cap = normalizeCap(typeof saved.cap === 'number' ? saved.cap : typeof saved.max === 'number' ? saved.max : null)
  const strictCap = saved.strictCap === true || saved.absolute === true
  if (typeof saved.minimum === 'number' && typeof saved.weight === 'number') {
    return { stat, minimum: num('minimum'), weight: num('weight'), cap, strictCap }
  }
  if (typeof saved.importance === 'number') {
    const level = num('importance')
    const minimum = num('minimum')
    // Importance 0 on a minimum used to mean the default importance.
    const weight = level > 0 ? leyPreset(stat, level - 1) : minimum > 0 ? leyPreset(stat, 2) : 0
    return { stat, minimum, weight, cap, strictCap }
  }
  if (typeof saved.goal === 'number') {
    return { stat, minimum: num('goal'), weight: num('weight'), cap, strictCap }
  }
  const minimum = num('minVal')
  if (minimum <= 0 && num('weight') <= 0) return emptyReq(stat)
  return { stat, minimum, weight: unitValue(stat), cap, strictCap }
}

export function loadSavedConfig(): OptimizerConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parseConfig(JSON.parse(raw)) : makeDefaultConfig()
  } catch {
    return makeDefaultConfig()
  }
}

// A goal's numbers, whatever wrote them (an old save, a shared order).
function boundedReq(r: ForgeRequirement): ForgeRequirement {
  const n = (v: number, max: number) => (Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0)
  const cap = r.cap != null && Number.isFinite(r.cap) && r.cap > 0 ? Math.min(MAX_GOAL, Math.round(r.cap)) : null
  return { ...r, minimum: n(r.minimum, MAX_GOAL), weight: n(r.weight, MAX_LEY), cap }
}

const EXO_KEYS = ['ap', 'mp', 'range', 'summons', 'onlyOnRing'] as const

/** A saved or shared order, untrusted: anything unknown or out of range falls back to the default. */
export function parseConfig(input: unknown): OptimizerConfig {
  const defaults = makeDefaultConfig()
  if (!input || typeof input !== 'object' || Array.isArray(input)) return defaults
  try {
    const parsed = input as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    const savedStats = (Array.isArray(parsed.stats) ? parsed.stats : []).filter((s: unknown) => s && typeof s === 'object') as Record<string, unknown>[]
    const current = parsed.defaultsRev === DEFAULTS_REV
    const exo = { ...defaults.exo }
    if (current && parsed.exo && typeof parsed.exo === 'object') {
      for (const k of EXO_KEYS) if (typeof parsed.exo[k] === 'boolean') exo[k] = parsed.exo[k]
      exo.maxCount = intIn(parsed.exo.maxCount, 0, 3, defaults.exo.maxCount)
    }
    return {
      ...defaults,
      maxLevel:            typeof parsed.maxLevel === 'number' ? clampLevel(parsed.maxLevel) : defaults.maxLevel,
      assumeFullyScrolled: current && typeof parsed.assumeFullyScrolled === 'boolean' ? parsed.assumeFullyScrolled : defaults.assumeFullyScrolled,
      transcendence:       parsed.transcendence !== false,
      exo,
      lockedSlots:         new Set<SlotId>(Array.isArray(parsed.lockedSlots) ? ALL_SLOTS.filter(s => parsed.lockedSlots.includes(s)) : []),
      intensity:           INTENSITIES.includes(parsed.intensity) ? parsed.intensity : defaults.intensity,
      custom:              sanitizeCustom(parsed.custom),
      passives:            PASSIVE_MODES.includes(parsed.passives) ? parsed.passives : defaults.passives,
      passiveExcluded:     sanitizeExcluded(parsed.passiveExcluded),
      passiveOverrides:    sanitizeOverrides(parsed.passiveOverrides),
      companionBonusCandidates: sanitizeLegendaryCandidates(parsed.companionBonusCandidates),
      legendary:           parsed.legendary !== false,
      proExo:              parsed.proExo === true,
      proExoLines:         sanitizeProLines(parsed.proExoLines),
      proExoCaps:          sanitizeProCaps(parsed.proExoCaps),
      proExoMax:           intIn(parsed.proExoMax, 1, 9, defaults.proExoMax),
      excludedKinds:       sanitizeKinds(parsed.excludedKinds),
      damage:              sanitizeDamage(parsed.damage),
      dracorunes:          parsed.dracorunes !== false,
      dracoruneKinds:      sanitizeDracoruneKinds(parsed.dracoruneKinds),
      transcendenceRunes:  sanitizeTranscendenceRunes(parsed.transcendenceRunes),
      // Vitality is no longer offered as a goal (HP covers it); an old order drops it.
      stats:               OPTIMIZER_STATS.map(s => s.key === 'vitality' ? emptyReq(s.key) : boundedReq(migrateReq(s.key, savedStats.find(ss => ss.stat === s.key)))),
    }
  } catch {
    return defaults
  }
}

export function persistConfig(config: OptimizerConfig) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...config, lockedSlots: [...config.lockedSlots], defaultsRev: DEFAULTS_REV }))
  } catch { /* quota errors ignored */ }
}

// Equipping a piece from the catalogue can lock its slot for the next Forge
// run, without the Forge modal ever mounting. Reads and writes the same
// saved config the modal itself loads into state, so the lock is there
// whenever it opens next.
export function pinSlotForForge(slot: SlotId) {
  const config = loadSavedConfig()
  if (config.lockedSlots.has(slot)) return
  persistConfig({ ...config, lockedSlots: new Set([...config.lockedSlots, slot]) })
}

// With legendary items off, every one of them is banned except the pinned ones.
export function withLegendaryBans(
  config: OptimizerConfig, picks: { required: number[]; banned: number[] }, items: readonly AppItem[],
) {
  if (config.legendary) return picks
  const extra = items.filter(it => it.legendary && !picks.required.includes(it.ankama_id) && !picks.banned.includes(it.ankama_id))
  return { ...picks, banned: [...picks.banned, ...extra.map(it => it.ankama_id)] }
}

/** The exos a forge may still place: the game counts one AP, one MP and one Range per character, so a kept piece's uses it up. */
export function exosLeft(exo: OptimizerConfig['exo'], keptRunes: Record<string, Record<string, number> | undefined>): OptimizerConfig['exo'] {
  const kept = (stat: string) => Object.values(keptRunes).some(map => (map?.[stat] ?? 0) > 0)
  return { ...exo, ap: exo.ap && !kept('AP'), mp: exo.mp && !kept('MP'), range: exo.range && !kept('Range') }
}

// `picks.required` holds only the items planRequired() could place.
export function toWireConfig(
  config: OptimizerConfig, islands: number, characterLevel: number,
  picks: { required: number[]; banned: number[] } = { required: [], banned: [] },
  passiveEffects: PassiveEffects[] = [],
  damage: { hit: ForgeDamage['hit']; spells: unknown[] } | null = null,
) {
  const proLines = PRO_LINES.filter(l => config.proExoLines.includes(l.id))
  const proCaps = sanitizeProCaps(config.proExoCaps)
  const capFor = (line: typeof PRO_LINES[number]) => proCaps[line.id] ?? proValue(line.weight)
  const runes = TRANSCENDENCE_STATS.filter(s => config.transcendenceRunes.includes(s))
  const transcendence = config.transcendence && runes.length > 0
  return {
    stats: config.stats.filter(isActive).map(r => {
      const cap = normalizeCap(r.cap)
      return {
        stat:     r.stat,
        goal:     r.minimum,
        weight:   r.weight,
        max:      cap,
        absolute: r.strictCap && cap != null,
      }
    }),
    exo:                 config.exo,
    maxLevel:            Math.min(clampLevel(config.maxLevel), clampLevel(characterLevel)),
    lockedSlots:         [...config.lockedSlots],
    assumeFullyScrolled: config.assumeFullyScrolled,
    bannedItems:         picks.banned,
    bannedTypes:         config.excludedKinds,
    requiredItems:       picks.required,
    // The 'off' gate is the caller's job: it must drop item passives but
    // keep the companion's legendary bonus (not a forgeable-item assumption).
    passiveEffects,
    transcendence,
    // The runes it may place when the player left some out; null: every one.
    // The engine only knows its full table, so the catalog narrows each item's.
    transcendenceStats:  transcendence && runes.length < TRANSCENDENCE_STATS.length ? runes : null,
    proExoMax:           config.proExo && config.proExoLines.length ? config.proExoMax : 0,
    proExoWeight:        Math.max(PRO_WEIGHT, ...proLines.map(l => capFor(l) * l.weight)),
    proExoLines:         proLines.flatMap(l => l.stats),
    proExoCaps:          Object.fromEntries(proLines.flatMap(l => l.stats.map(s => [s, capFor(l)]))),
    islands,
    // Damage mode: the engine scores these spells once every minimum is met.
    damage,
  }
}
