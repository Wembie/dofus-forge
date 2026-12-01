import type { AppSpell, AppSpellEffect } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import { calcDamage, type ElemKey } from '@/features/spells/spellDamage.ts'
import {
  collapseTieredOutcomes, dedupEffects, hasDescargaPattern, hasTieredOutcomes, rangeKind, spellGrade, spellMods,
} from '@/features/spells/spellCalc.ts'
import type { DamageHit, ForgeDamage } from './types.ts'

// Damage mode: which of the class's spells an order averages, reduced to
// the instant hits the engine scores (the sheet's own rules: duplicate AoE
// lines once, no conditional branch, no poison tick, a charge spell's
// discharge only, the base tier of tiered outcomes), and the exact hits a
// forged piece then deals with them.

export const DAMAGE_ELEMENTS: ElemKey[] = ['neutral', 'earth', 'fire', 'water', 'air']
export const DAMAGE_HITS: DamageHit[] = ['normal', 'crit', 'expected']
/** Icon of each element's Damage stat. */
export const ELEMENT_ICON: Record<ElemKey, string> = {
  neutral: 'neutral_damage', earth: 'strength_damage', fire: 'intelligence_damage', water: 'chance_damage', air: 'agility_damage',
}

type Line = { element: ElemKey; min: number; max: number }

export type DamageSpell = {
  spell: AppSpell
  elements: ElemKey[]
  /** Base critical chance; 0 when the spell cannot crit. */
  critChance: number
  minRange: number
  maxRange: number
  normal: Line[]
  /** Critical lines, empty when the spell cannot crit. */
  crit: Line[]
}

const isHit = (e: AppSpellEffect) => e.kind === 'damage' || e.kind === 'steal'
const counted = (e: AppSpellEffect) => isHit(e) || e.kind === 'poison'
const lineOf = (e: AppSpellEffect): Line => ({ element: e.element, min: e.min, max: e.max > 0 ? e.max : e.min })

/** A spell at the character's grade as the engine scores it; null without an instant hit. */
export function damageSpell(spell: AppSpell, level: number): DamageSpell | null {
  if (spell.element === 'mixed') return null
  const grade = spellGrade(level)
  const lvl = spell.levels.find(l => l.grade === grade) ?? spell.levels.at(-1)
  if (!lvl) return null
  const effects = dedupEffects(lvl.effects)
  // A critical line answers the normal line at the same place among the hits (as on the sheet).
  const crits = dedupEffects(lvl.critEffects ?? []).filter(counted)
  let n = 0
  const paired = effects.flatMap(e => (counted(e) ? [{ e, crit: crits[n++] as AppSpellEffect | undefined }] : []))
  let hits = paired.filter(p => isHit(p.e) && !p.e.condition)
  if (hasDescargaPattern(hits.map(p => p.e))) hits = hits.filter(p => p.e.kind === 'damage')
  if (hasTieredOutcomes(hits.map(p => p.e))) {
    const kept = new Set(collapseTieredOutcomes(hits.map(p => p.e)))
    hits = hits.filter(p => kept.has(p.e))
  }
  if (!hits.length) return null
  const crit = lvl.critChance > 0 && hits.every(p => p.crit && isHit(p.crit)) ? hits.map(p => lineOf(p.crit!)) : []
  const normal = hits.map(p => lineOf(p.e))
  return {
    spell,
    elements: [...new Set(normal.map(l => l.element))],
    critChance: crit.length ? lvl.critChance : 0,
    minRange: lvl.minRange,
    maxRange: lvl.maxRange,
    normal,
    crit,
  }
}

/** Every spell of the class that hits, in the class's own order. */
export function damageSpells(spells: AppSpell[], level: number): DamageSpell[] {
  return spells.map(s => damageSpell(s, level)).filter((s): s is DamageSpell => s != null)
}

/** The class's elements, in the usual element order. */
export function classElements(spells: DamageSpell[]): ElemKey[] {
  const have = new Set(spells.flatMap(s => s.elements))
  return DAMAGE_ELEMENTS.filter(e => have.has(e))
}

/** The spells an order averages: those touching a chosen element, minus the ones left out. */
export function orderSpells(spells: DamageSpell[], damage: ForgeDamage): DamageSpell[] {
  const chosen = new Set(damage.elements)
  const out = new Set(damage.excluded)
  return spells.filter(s => s.elements.some(e => chosen.has(e)) && !out.has(s.spell.id))
}

const avg = (lines: Line[]) => lines.map(l => ({ element: l.element, base: (l.min + l.max) / 2 }))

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

export type SpellHits = {
  normal: [number, number]
  crit: [number, number] | null
  /** Chance to crit with these stats (0–100); 0 when the spell cannot. */
  critPct: number
  /** Average hit for the order's choice of hit. */
  average: number
}

/** A spell's exact hits with a build's stats, as the spells sheet shows them. */
export function spellHits(s: DamageSpell, stats: StatBlock, hit: DamageHit): SpellHits {
  const mods = spellMods(stats, s.minRange, s.maxRange)
  const sum = (lines: Line[], flat: number): [number, number] => [
    lines.reduce((t, l) => t + calcDamage(l.min, l.element, stats, mods, flat), 0),
    lines.reduce((t, l) => t + calcDamage(l.max, l.element, stats, mods, flat), 0),
  ]
  const normal = sum(s.normal, 0)
  const crit = s.crit.length ? sum(s.crit, stats.critDamage) : null
  const critPct = crit ? Math.max(0, Math.min(100, s.critChance + stats.critChance)) : 0
  const mid = (r: [number, number]) => (r[0] + r[1]) / 2
  const p = hit === 'normal' || !crit ? 0 : hit === 'crit' ? 1 : critPct / 100
  return { normal, crit, critPct, average: mid(normal) * (1 - p) + (crit ? mid(crit) : 0) * p }
}
