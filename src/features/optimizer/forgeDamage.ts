import type { AppEffect } from '@/data/loaders.ts'
import type { AppSpell, AppSpellEffect } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { attackElement, calcDamage, type ElemKey, type TargetResistances } from '@/features/spells/spellDamage.ts'
import {
  chargeBonuses, collapseTieredOutcomes, dropStealTwins, effectPairs, hasDescargaPattern, hasTieredOutcomes, rangeKind, spellMods, type EffectPair,
} from '@/features/spells/spellCalc.ts'
import { castLevel } from '@/features/spells/itemSpellModifiers.ts'
import type { DamageHit, ForgeDamage } from './types.ts'

// Damage mode: the class's spells reduced to the hit each cast surely deals
// to its target, which the engine averages, plus what that hit leaves aside
// (shown, never added). Read from the game's own flags:
// - a branch under a condition (a state, a shield, the target's HP) is out;
// - a delayed line lands turns later, often only under a condition
//   (Persecuting Arrow: only out of sight);
// - a tooltip-only line is damage a sub-spell or a zone deals (Hard Cash's
//   splash on the cells around, Boomerang Arrow's return): out when the
//   spell has a hit of its own, the hit itself when it has none;
// - random outcomes (Topkaj) count by their odds; tiers that are not random
//   (a charge's payouts) keep the base one; a charge spell counts uncharged;
// - poison ticks at turn start or end, never with the cast.

export const DAMAGE_ELEMENTS: ElemKey[] = ['neutral', 'earth', 'fire', 'water', 'air']
export const DAMAGE_HITS: DamageHit[] = ['expected', 'normal', 'crit']
const SCALED_ELEMENTS: ElemKey[] = ['earth', 'fire', 'water', 'air']
/** Icon of each element's Damage stat. */
export const ELEMENT_ICON: Record<ElemKey, string> = {
  neutral: 'neutral_damage', earth: 'strength_damage', fire: 'intelligence_damage', water: 'chance_damage', air: 'agility_damage',
}

/** One damage line of the hit; `share` < 1 for a random outcome, the number of hits for a repeated one. */
export type Line = { element: ElemKey; min: number; max: number; share: number; best?: 'best' | 'worst' }

/** Damage the spell deals outside its sure hit. */
export type DamageExtra =
  | { kind: 'delayed'; element: ElemKey; best?: 'best' | 'worst'; min: number; max: number; turns: number }
  | { kind: 'secondary'; element: ElemKey; best?: 'best' | 'worst'; min: number; max: number }
  | { kind: 'poison'; element: ElemKey; best?: 'best' | 'worst'; min: number; max: number; turns: number }
  /** One entry per charge tier (the sheet's rows), ascending: index 0 is the first charge. */
  | { kind: 'charged'; bonuses: number[] }

export type DamageSpell = {
  spell: AppSpell
  /** The elements it can hit with: all four for a best-element hit. */
  elements: ElemKey[]
  ap: number
  maxPerTurn: number
  /** Base critical chance; 0 when the spell cannot crit. */
  critChance: number
  minRange: number
  maxRange: number
  normal: Line[]
  /** Critical lines, empty when the spell cannot crit. */
  crit: Line[]
  /** Where the hit comes from: its own lines, or only a delayed or indirect hit. */
  source: 'direct' | 'delayed' | 'secondary'
  extras: DamageExtra[]
}

const isHit = (e: AppSpellEffect) => e.kind === 'damage' || e.kind === 'steal'
const counted = (e: AppSpellEffect) => isHit(e) || e.kind === 'poison'
const top = (e: AppSpellEffect) => (e.max > 0 ? e.max : e.min)
/** A best or worst element line, whose element the character's stats decide. */
const scaled = (e: AppSpellEffect) => (e.best ? { best: e.best } : {})
const same = (a: AppSpellEffect, b: AppSpellEffect) => a.element === b.element && a.best === b.best && a.min === b.min && top(a) === top(b)

// Random outcomes share the hit by their odds; the others count whole.
function shares(hits: EffectPair[]): number[] {
  const odds = hits.reduce((t, p) => t + (p.e.chance ?? 0), 0)
  return hits.map(p => (p.e.chance && odds > 0 ? p.e.chance / odds : 1))
}

/** A spell at the character's grade as damage mode counts it; null when it is locked or deals no damage. */
export function damageSpell(spell: AppSpell, level: number, itemEffects: AppEffect[] = []): DamageSpell | null {
  if (spell.element === 'mixed') return null
  const lvl = castLevel(spell, level, itemEffects)
  if (!lvl) return null
  // Each line with its critical twin, as on the sheet.
  const pairs = effectPairs(lvl.effects, lvl.critEffects).filter(p => counted(p.e))
  const open = pairs.filter(p => !p.e.condition)
  const hits = open.filter(p => isHit(p.e))
  const real = hits.filter(p => !p.e.delayed && !p.e.display)
  const shown = hits.filter(p => !p.e.delayed && p.e.display)
  const delayed = hits.filter(p => p.e.delayed)

  let source: DamageSpell['source'] = 'direct'
  let main = real
  if (!main.length && shown.length) [main, source] = [shown, 'secondary']
  if (!main.length && delayed.length) [main, source] = [delayed, 'delayed']
  if (!main.length) return null
  // A charge and its discharge (Devouring Arrow): the first cast is the first steal.
  main = hasDescargaPattern(main.map(p => p.e)) ? main.filter(p => p.e.kind === 'steal') : dropStealTwins(main, p => p.e)
  if (!main.some(p => p.e.chance) && hasTieredOutcomes(main.map(p => p.e))) {
    const kept = new Set(collapseTieredOutcomes(main.map(p => p.e)))
    main = main.filter(p => kept.has(p.e))
  }

  const extras: DamageExtra[] = []
  if (source !== 'delayed') {
    for (const p of delayed) extras.push({ kind: 'delayed', element: p.e.element, ...scaled(p.e), min: p.e.min, max: top(p.e), turns: p.e.delayed! })
  }
  if (source === 'direct') {
    // A tooltip line repeating the hit is the same hit; another value lands elsewhere.
    for (const p of shown) if (!main.some(m => same(m.e, p.e))) extras.push({ kind: 'secondary', element: p.e.element, ...scaled(p.e), min: p.e.min, max: top(p.e) })
  }
  for (const p of open.filter(q => q.e.kind === 'poison')) {
    extras.push({ kind: 'poison', element: p.e.element, ...scaled(p.e), min: p.e.min, max: top(p.e), turns: p.e.turns ?? 1 })
  }
  const bonuses = chargeBonuses(lvl.effects, spell.id)
  if (bonuses.length) extras.push({ kind: 'charged', bonuses })

  const share = shares(main).map((odds, i) => odds * (main[i].e.hits ?? 1))
  const line = (e: AppSpellEffect, i: number): Line => ({ element: e.element, ...scaled(e), min: e.min, max: top(e), share: share[i] })
  const crit = lvl.critChance > 0 && main.every(p => p.crit && isHit(p.crit)) ? main.map((p, i) => line(p.crit!, i)) : []
  const normal = main.map((p, i) => line(p.e, i))
  return {
    spell,
    elements: [...new Set(normal.flatMap(l => (l.best ? SCALED_ELEMENTS : l.element)))],
    ap: lvl.ap,
    maxPerTurn: lvl.maxPerTurn,
    critChance: crit.length ? lvl.critChance : 0,
    minRange: lvl.minRange,
    maxRange: lvl.maxRange,
    normal,
    crit,
    source,
    extras,
  }
}

/** Every spell of the class that deals damage, in the class's own order. */
export function damageSpells(spells: AppSpell[], level: number): DamageSpell[] {
  return spells.map(s => damageSpell(s, level)).filter((s): s is DamageSpell => s != null)
}

/**
 * The same spell with the bonuses of the items worn, for the figures shown. The search
 * itself averages the plain spells: each candidate wears other items.
 */
export function withItems(s: DamageSpell, level: number, itemEffects: AppEffect[]): DamageSpell {
  return itemEffects.some(e => e.min === s.spell.id) ? damageSpell(s.spell, level, itemEffects) ?? s : s
}

/** Most casts a spell with no per-turn limit can take in a combo. */
export const CAST_CAP = 10
/** Most casts of a spell in one turn. */
export const castCap = (s: DamageSpell) => (s.maxPerTurn > 0 ? s.maxPerTurn : CAST_CAP)
/** How many times the combo casts a spell: a whole number from 1 to its cap. */
export function castsOf(s: DamageSpell, casts: ForgeDamage['casts']): number {
  const n = casts?.[s.spell.id]
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(1, Math.min(castCap(s), Math.round(n))) : 1
}

/** The combo's casts and AP, every spell counted as many times as it is cast. */
export function comboTotals(spells: DamageSpell[], casts: ForgeDamage['casts']): { casts: number; ap: number } {
  return spells.reduce((t, s) => {
    const n = castsOf(s, casts)
    return { casts: t.casts + n, ap: t.ap + n * s.ap }
  }, { casts: 0, ap: 0 })
}

/** The spells an order averages, in catalog order. */
export function orderSpells(spells: DamageSpell[], damage: ForgeDamage): DamageSpell[] {
  const chosen = new Set(damage.spells)
  return spells.filter(s => chosen.has(s.spell.id))
}

// Each element's characteristic, and the elements a characteristic scales.
const CHAR_OF: Record<ElemKey, 'strength' | 'intelligence' | 'chance' | 'agility'> = {
  neutral: 'strength', earth: 'strength', fire: 'intelligence', water: 'chance', air: 'agility',
}

/**
 * The elements a build plays: those of the characteristics the order asks
 * for, or else the build's strongest characteristic and any within 75% of
 * it (a multi-element build). Empty when nothing stands out yet.
 */
export function playedElements(goalChars: string[], stats: StatBlock | null): ElemKey[] {
  const asked = DAMAGE_ELEMENTS.filter(e => goalChars.includes(CHAR_OF[e]))
  if (asked.length) return asked
  if (!stats) return []
  const value = (e: ElemKey) => stats[CHAR_OF[e]] + stats.power
  const best = Math.max(...DAMAGE_ELEMENTS.map(value))
  return best > 0 ? DAMAGE_ELEMENTS.filter(e => value(e) >= best * 0.75) : []
}

/**
 * Spells whose hit is all in the played elements: an air build gets only its air spells,
 * and those that hit in its best element.
 */
export function suggestedSpells(spells: DamageSpell[], elements: ElemKey[]): number[] {
  const played = new Set(elements)
  const inBest = SCALED_ELEMENTS.some(e => played.has(e))
  return spells
    .filter(s => {
      const own = s.normal.filter(l => l.best !== 'worst')
      return own.length > 0 && own.every(l => (l.best ? inBest : played.has(l.element)))
    })
    .map(s => s.spell.id)
}

/**
 * The element a best (and a worst) element spell counts with during a search, one for
 * every candidate: the order's strongest played element with the build as it stands, and
 * the weakest of the others.
 */
function searchElements(played: ElemKey[], stats: StatBlock | null) {
  const value = (e: ElemKey) => (stats ? stats[CHAR_OF[e]] : 0)
  const own = SCALED_ELEMENTS.filter(e => played.includes(e))
  const best = (own.length ? own : SCALED_ELEMENTS).reduce((a, e) => (value(e) > value(a) ? e : a))
  const rest = SCALED_ELEMENTS.filter(e => e !== best)
  const idle = rest.filter(e => !own.includes(e))
  const worst = (idle.length ? idle : rest).reduce((a, e) => (value(e) <= value(a) ? e : a))
  return { best, worst }
}

function wireLines(lines: Line[], scaledTo: { best: ElemKey; worst: ElemKey }, resistances?: TargetResistances): WireLine[] {
  return lines.flatMap(l => {
    const element = l.best ? scaledTo[l.best] : l.element
    const r = resistances?.[element]
    // One endpoint can be fully blocked while the other still deals damage.
    if ((r?.fixed || r?.percent) && l.min !== l.max) {
      return [l.min, l.max].map(base => ({ element, base, share: l.share / 2 }))
    }
    return [{ element, base: (l.min + l.max) / 2, share: l.share }]
  })
}

/**
 * One entry of a turn for the engine: a spell cast, or a hit with the weapon of
 * each candidate build (the engine reads that weapon's lines, critical chance and
 * bonus and range, with % Weapon Damage; bare hands when it wears none). The
 * weapon's element transform of the sheet is not applied.
 */
export type DamageEntry = {
  /** The spell cast; ignored for a weapon hit. */
  cast?: DamageSpell
  weapon?: boolean
  /** Times it happens in the turn (default 1). */
  weight?: number
  /** Added to the base roll of each of its lines (damage that grows with each cast). */
  flat?: number
  /** Power this entry alone gets (Weapon Skill on weapon hits, a buff cast before it). */
  power?: number
}

type WireLine = { element: ElemKey; base: number; share: number }
export type WireSpell = {
  weight: number
  critChance: number
  range: string
  normal: WireLine[]
  crit: WireLine[]
  weapon?: true
  flat?: number
  power?: number
  resistances?: TargetResistances
  /** The element a best-element weapon line hits with. */
  bestElement?: ElemKey
}
export type DamageWire = { hit: DamageHit; spells: WireSpell[] }

/**
 * One weighted entry the engine averages: a spell, or a weapon hit (whose lines the
 * engine reads from each candidate's own weapon), and what the combo's earlier casts
 * add to it. The optional fields are the automatic combo's.
 */
export type WireEntry = {
  spell: DamageSpell
  weight: number
  weapon?: boolean
  /** Added to the base of every line (a flat Damage buff brought back to base damage). */
  flat?: number
  /** Power added to this entry only (a power buff cast before it). */
  power?: number
  /** Critical chance added to this entry only; a weapon hit uses its weapon's own. */
  critChance?: number
}

type Entry = Omit<WireEntry, 'spell'> & { spell?: DamageSpell }

const isEntry = (s: DamageSpell | DamageEntry): s is DamageEntry => !('normal' in s)

/**
 * What the engine receives; null when no spell is left to average. A plain spell
 * weighs its casts, so the engine ranks pieces as the combo's total damage does;
 * entries carry their own weight and bonuses.
 */
export function damageWire(spells: readonly (DamageSpell | DamageEntry)[], hit: DamageHit, played: ElemKey[] = [], stats: StatBlock | null = null, casts?: ForgeDamage['casts'], resistances?: TargetResistances): DamageWire | null {
  const entries: Entry[] = spells
    .filter(s => !isEntry(s) || s.weapon || s.cast)
    .map(s => (isEntry(s) ? { spell: s.cast, weight: s.weight ?? 1, weapon: s.weapon, flat: s.flat, power: s.power } : { spell: s, weight: castsOf(s, casts) }))
  return toWire(entries, hit, played, stats, resistances)
}

/** The engine's damage config for weighted entries; null when there is none. */
export function entriesWire(entries: WireEntry[], hit: DamageHit, played: ElemKey[] = [], stats: StatBlock | null = null, resistances?: TargetResistances): DamageWire | null {
  return toWire(entries, hit, played, stats, resistances)
}

function toWire(entries: Entry[], hit: DamageHit, played: ElemKey[], stats: StatBlock | null, resistances?: TargetResistances): DamageWire | null {
  if (!entries.length) return null
  const elements = searchElements(played, stats)
  const plain = (s: DamageSpell, weight: number): WireSpell => ({
    weight,
    critChance: s.critChance,
    range: rangeKind(s.maxRange) ?? '',
    normal: wireLines(s.normal, elements, resistances),
    crit: wireLines(s.crit, elements, resistances),
  })
  return {
    hit,
    spells: entries.map(({ spell: s, weight, weapon, flat, power, critChance }) => {
      const bonuses = { ...(resistances ? { resistances } : {}), ...(flat ? { flat } : {}), ...(power ? { power: Math.round(power) } : {}) }
      if (weapon || !s) return { weight, critChance: 0, range: '', normal: [], crit: [], weapon: true as const, bestElement: elements.best, ...bonuses }
      return { ...plain(s, weight), ...(critChance && s.critChance > 0 ? { critChance: s.critChance + critChance } : {}), ...bonuses }
    }),
  }
}

/** A character with no stats yet: the spells' base rolls. */
export const NO_STATS = {
  strength: 0, intelligence: 0, chance: 0, agility: 0, power: 0, damage: 0, bestElemDamage: 0,
  critDamage: 0, critChance: 0, earthDamage: 0, fireDamage: 0, waterDamage: 0, airDamage: 0, neutralDamage: 0,
  spellDamagePercent: 0, weaponDamagePercent: 0, meleeDamagePercent: 0, rangedDamagePercent: 0,
} as StatBlock

export type SpellHits = {
  /** Rolls of the hit; a random outcome counts by its odds. */
  normal: [number, number]
  crit: [number, number] | null
  /** Chance to crit with these stats (0–100); 0 when the spell cannot. */
  critPct: number
  /** Average hit for the order's choice of hit. */
  average: number
}

/** A spell's hits with a build's stats, line by line as the spells sheet computes them. */
export function spellHits(s: DamageSpell, stats: StatBlock, hit: DamageHit, resistances?: TargetResistances): SpellHits {
  const mods = { ...spellMods(stats, s.maxRange), resistances }
  const sum = (lines: Line[], flat: number): [number, number] => [
    Math.round(lines.reduce((t, l) => t + l.share * calcDamage(l.min, attackElement(l, stats), stats, mods, flat), 0)),
    Math.round(lines.reduce((t, l) => t + l.share * calcDamage(l.max, attackElement(l, stats), stats, mods, flat), 0)),
  ]
  const normal = sum(s.normal, 0)
  const crit = s.crit.length ? sum(s.crit, stats.critDamage) : null
  const critPct = crit ? Math.max(0, Math.min(100, s.critChance + stats.critChance)) : 0
  const mid = (r: [number, number]) => (r[0] + r[1]) / 2
  const p = hit === 'normal' || !crit ? 0 : hit === 'crit' ? 1 : critPct / 100
  return { normal, crit, critPct, average: mid(normal) * (1 - p) + (crit ? mid(crit) : 0) * p }
}

/** One charge tier's hit: its flat bonus added to every line of the base hit. */
export function chargeTierHits(s: DamageSpell, bonus: number, stats: StatBlock, resistances?: TargetResistances): [number, number] {
  const mods = { ...spellMods(stats, s.maxRange), resistances }
  const sum = (of: (l: Line) => number) =>
    Math.round(s.normal.reduce((t, l) => t + l.share * calcDamage(of(l) + bonus, attackElement(l, stats), stats, mods), 0))
  return [sum(l => l.min), sum(l => l.max)]
}

/** An extra's rolls with a build's stats; a charge's own tiers come from chargeTierHits instead. */
export function extraHits(s: DamageSpell, x: DamageExtra, stats: StatBlock, resistances?: TargetResistances): [number, number] {
  if (x.kind === 'charged') return chargeTierHits(s, x.bonuses.at(-1) ?? 0, stats, resistances)
  const mods = { ...spellMods(stats, s.maxRange), resistances }
  const element = attackElement(x, stats)
  return [calcDamage(x.min, element, stats, mods), calcDamage(x.max, element, stats, mods)]
}
