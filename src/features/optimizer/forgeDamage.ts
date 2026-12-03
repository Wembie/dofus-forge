import type { AppSpell, AppSpellEffect, AppSpellLevel } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { calcDamage, type ElemKey } from '@/features/spells/spellDamage.ts'
import {
  collapseTieredOutcomes, dedupEffects, hasDescargaPattern, hasTieredOutcomes, rangeKind, spellGrade, spellMods,
} from '@/features/spells/spellCalc.ts'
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
/** Icon of each element's Damage stat. */
export const ELEMENT_ICON: Record<ElemKey, string> = {
  neutral: 'neutral_damage', earth: 'strength_damage', fire: 'intelligence_damage', water: 'chance_damage', air: 'agility_damage',
}

/** One damage line of the hit; `share` < 1 for a random outcome. */
export type Line = { element: ElemKey; min: number; max: number; share: number }

/** Damage the spell deals outside its sure hit. */
export type DamageExtra =
  | { kind: 'delayed'; element: ElemKey; min: number; max: number; turns: number }
  | { kind: 'secondary'; element: ElemKey; min: number; max: number }
  | { kind: 'poison'; element: ElemKey; min: number; max: number; turns: number }
  /** One entry per charge tier (the sheet's rows), ascending: index 0 is the first charge. */
  | { kind: 'charged'; bonuses: number[] }

export type DamageSpell = {
  spell: AppSpell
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

type Pair = { e: AppSpellEffect; crit: AppSpellEffect | undefined }

const isHit = (e: AppSpellEffect) => e.kind === 'damage' || e.kind === 'steal'
const counted = (e: AppSpellEffect) => isHit(e) || e.kind === 'poison'
const top = (e: AppSpellEffect) => (e.max > 0 ? e.max : e.min)
const same = (a: AppSpellEffect, b: AppSpellEffect) => a.element === b.element && a.min === b.min && top(a) === top(b)

// Every charge tier a self-charging spell adds, ascending (the sheet's charge rows).
function chargeBonuses(lvl: AppSpellLevel, spellId: number): number[] {
  const buffs = lvl.effects.filter(e => e.kind === 'spell_buff' && e.spellId === spellId).sort((a, b) => (a.stack ?? 0) - (b.stack ?? 0))
  if (!buffs.length) return []
  const explicit = buffs.filter(b => (b.stack ?? 0) >= 1)
  if (explicit.length) {
    const allSame = explicit.every(b => b.min === explicit[0].min)
    const baseStack = allSame ? Math.min(...explicit.map(b => b.stack ?? 1)) : 1
    return explicit.map(b => (allSame ? b.min * ((b.stack ?? 1) / baseStack) : b.min))
  }
  const n = buffs[0].turns && buffs[0].turns > 0 ? Math.min(buffs[0].turns, 3) : 3
  return Array.from({ length: n }, (_, i) => buffs[0].min * (i + 1))
}

// Random outcomes share the hit by their odds; the others count whole.
function shares(hits: Pair[]): number[] {
  const odds = hits.reduce((t, p) => t + (p.e.chance ?? 0), 0)
  return hits.map(p => (p.e.chance && odds > 0 ? p.e.chance / odds : 1))
}

/** A spell at the character's grade as damage mode counts it; null when it deals no damage. */
export function damageSpell(spell: AppSpell, level: number): DamageSpell | null {
  if (spell.element === 'mixed') return null
  const grade = spellGrade(level)
  const lvl = spell.levels.find(l => l.grade === grade) ?? spell.levels.at(-1)
  if (!lvl) return null
  const effects = dedupEffects(lvl.effects.filter(e => !(e.kind === 'spell_buff' && e.spellId === spell.id)))
  // A critical line answers the normal line at the same place among the hits (as on the sheet).
  const crits = dedupEffects(lvl.critEffects ?? []).filter(counted)
  let n = 0
  const pairs: Pair[] = effects.flatMap(e => (counted(e) ? [{ e, crit: crits[n++] as AppSpellEffect | undefined }] : []))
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
  if (hasDescargaPattern(main.map(p => p.e))) main = main.filter(p => p.e.kind === 'damage')
  if (!main.some(p => p.e.chance) && hasTieredOutcomes(main.map(p => p.e))) {
    const kept = new Set(collapseTieredOutcomes(main.map(p => p.e)))
    main = main.filter(p => kept.has(p.e))
  }

  const extras: DamageExtra[] = []
  if (source !== 'delayed') {
    for (const p of delayed) extras.push({ kind: 'delayed', element: p.e.element, min: p.e.min, max: top(p.e), turns: p.e.delayed! })
  }
  if (source === 'direct') {
    // A tooltip line repeating the hit is the same hit; another value lands elsewhere.
    for (const p of shown) if (!main.some(m => same(m.e, p.e))) extras.push({ kind: 'secondary', element: p.e.element, min: p.e.min, max: top(p.e) })
  }
  for (const p of open.filter(q => q.e.kind === 'poison')) {
    extras.push({ kind: 'poison', element: p.e.element, min: p.e.min, max: top(p.e), turns: p.e.turns ?? 1 })
  }
  const bonuses = chargeBonuses(lvl, spell.id)
  if (bonuses.length) extras.push({ kind: 'charged', bonuses })

  const share = shares(main)
  const line = (e: AppSpellEffect, i: number): Line => ({ element: e.element, min: e.min, max: top(e), share: share[i] })
  const crit = lvl.critChance > 0 && main.every(p => p.crit && isHit(p.crit)) ? main.map((p, i) => line(p.crit!, i)) : []
  const normal = main.map((p, i) => line(p.e, i))
  return {
    spell,
    elements: [...new Set(normal.map(l => l.element))],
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

/** Spells whose hit is all in the played elements: an air build gets only its air spells. */
export function suggestedSpells(spells: DamageSpell[], elements: ElemKey[]): number[] {
  const played = new Set(elements)
  return spells.filter(s => s.elements.every(e => played.has(e))).map(s => s.spell.id)
}

const avg = (lines: Line[]) => lines.map(l => ({ element: l.element, base: (l.min + l.max) / 2, share: l.share }))

/** What the engine receives; null when no spell is left to average. */
export function damageWire(spells: DamageSpell[], hit: DamageHit) {
  if (!spells.length) return null
  return {
    hit,
    spells: spells.map(s => ({
      weight: 1,
      critChance: s.critChance,
      range: rangeKind(s.minRange, s.maxRange) ?? '',
      normal: avg(s.normal),
      crit: avg(s.crit),
    })),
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
export function spellHits(s: DamageSpell, stats: StatBlock, hit: DamageHit): SpellHits {
  const mods = spellMods(stats, s.minRange, s.maxRange)
  const sum = (lines: Line[], flat: number): [number, number] => [
    Math.round(lines.reduce((t, l) => t + l.share * calcDamage(l.min, l.element, stats, mods, flat), 0)),
    Math.round(lines.reduce((t, l) => t + l.share * calcDamage(l.max, l.element, stats, mods, flat), 0)),
  ]
  const normal = sum(s.normal, 0)
  const crit = s.crit.length ? sum(s.crit, stats.critDamage) : null
  const critPct = crit ? Math.max(0, Math.min(100, s.critChance + stats.critChance)) : 0
  const mid = (r: [number, number]) => (r[0] + r[1]) / 2
  const p = hit === 'normal' || !crit ? 0 : hit === 'crit' ? 1 : critPct / 100
  return { normal, crit, critPct, average: mid(normal) * (1 - p) + (crit ? mid(crit) : 0) * p }
}

/** One charge tier's hit: its flat bonus added to every line of the base hit. */
export function chargeTierHits(s: DamageSpell, bonus: number, stats: StatBlock): [number, number] {
  const mods = spellMods(stats, s.minRange, s.maxRange)
  return [
    s.normal.reduce((t, l) => t + calcDamage(l.min + bonus, l.element, stats, mods), 0),
    s.normal.reduce((t, l) => t + calcDamage(l.max + bonus, l.element, stats, mods), 0),
  ]
}

/** An extra's rolls with a build's stats; a charge's own tiers come from chargeTierHits instead. */
export function extraHits(s: DamageSpell, x: DamageExtra, stats: StatBlock): [number, number] {
  if (x.kind === 'charged') return chargeTierHits(s, x.bonuses.at(-1) ?? 0, stats)
  const mods = spellMods(stats, s.minRange, s.maxRange)
  return [calcDamage(x.min, x.element, stats, mods), calcDamage(x.max, x.element, stats, mods)]
}
