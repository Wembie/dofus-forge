import type { AppSpell, AppSpellEffect, AppSpellLevel } from '@/data/spellLoaders.ts'
import { collapseTieredOutcomes, conditionKey, dedupEffects, dropStealTwins, hasDescargaPattern } from '@/features/spells/spellCalc.ts'

export type DamageElement = 'earth' | 'fire' | 'water' | 'air' | 'neutral'
export const DAMAGE_ELEMENTS: readonly DamageElement[] = ['earth', 'fire', 'water', 'air', 'neutral']
/** The levels every class guide compares at (and computes stuffs for). */
export const GUIDE_LEVELS = [20, 50, 80, 110, 140, 170, 200] as const

/**
 * Base damage per element of one cast, by the planner's own rules for a single
 * hit (src/features/spells/spellView.ts): area duplicates dropped, only the
 * discharge of a charge/discharge spell, the first tier of mutually exclusive
 * outcomes, and nothing that lands later (delayed hits, poison ticks), shows
 * only in the tooltip, or is a fixed value that no characteristic scales.
 * When no unconditional line deals damage, the best conditional branch does.
 */
export function gradeDamage(level: AppSpellLevel): Partial<Record<DamageElement, number>> {
  const effects = dedupEffects(level.effects).filter(e =>
    (e.kind === 'damage' || e.kind === 'steal') && !e.display && !e.delayed && e.max > 0)
  const groups = new Map<string, AppSpellEffect[]>()
  for (const e of effects) {
    const key = conditionKey(e.condition)
    groups.set(key, [...(groups.get(key) ?? []), e])
  }
  const sumOf = (lines: AppSpellEffect[]) => {
    const hits = collapseTieredOutcomes(hasDescargaPattern(lines) ? lines.filter(e => e.kind === 'damage') : dropStealTwins(lines, e => e))
    const out: Partial<Record<DamageElement, number>> = {}
    for (const e of hits) out[e.element] = (out[e.element] ?? 0) + ((e.min + e.max) / 2) * (e.hits ?? 1)
    return out
  }
  const total = (d: Partial<Record<DamageElement, number>>) => Object.values(d).reduce((a, b) => a + (b ?? 0), 0)
  let best = sumOf(groups.get('') ?? [])
  if (total(best) === 0) {
    for (const [key, lines] of groups) {
      if (key === '') continue
      const d = sumOf(lines)
      if (total(d) > total(best)) best = d
    }
  }
  for (const el of Object.keys(best) as DamageElement[]) best[el] = Math.round(best[el]!)
  return best
}

/** Damage per AP of one cast; a random-element spell counts its best element, not all of them. */
export function damagePerAp(spell: AppSpell, level: AppSpellLevel, damage = gradeDamage(level)): number {
  if (level.ap <= 0) return 0
  const values = Object.values(damage).map(v => v ?? 0)
  const hit = spell.element === 'mixed' ? Math.max(0, ...values) : values.reduce((a, b) => a + b, 0)
  return Math.round((hit / level.ap) * 10) / 10
}

/** The highest grade a character of `level` has, or null when the spell is still locked. */
export function gradeAt(spell: AppSpell, unlock: number[] | undefined, level: number): AppSpellLevel | null {
  if (!unlock?.length) return spell.levels[spell.levels.length - 1] ?? null
  let found: AppSpellLevel | null = null
  for (const l of spell.levels) {
    const at = unlock[l.grade - 1]
    if (at != null && at <= level) found = l
  }
  return found
}

export type ElementAtLevel = {
  element: DamageElement
  /** Damaging spells of this element the character has at that level. */
  spells: number
  /** Best average damage per AP among them. */
  bestPerAp: number
}

/** `leaders`: the elements with the most damaging spells whose best damage per AP is within 15% of the top one (several = a tie). */
export type LevelRow = { level: number; elements: ElementAtLevel[]; leaders: DamageElement[] }

/**
 * For each guide level, the elements the class can hit with: how many of
 * its damaging spells it has by then and the best damage per AP.
 */
export function elementsByLevel(spells: AppSpell[], unlock: Record<number, number[]>, levels: readonly number[] = GUIDE_LEVELS): LevelRow[] {
  return levels.map(level => {
    const by = new Map<DamageElement, ElementAtLevel>()
    for (const sp of spells) {
      const grade = gradeAt(sp, unlock[sp.id], level)
      if (!grade) continue
      const dmg = gradeDamage(grade)
      for (const [el, v] of Object.entries(dmg) as [DamageElement, number][]) {
        if (!v) continue
        const row = by.get(el) ?? { element: el, spells: 0, bestPerAp: 0 }
        row.spells += 1
        row.bestPerAp = Math.max(row.bestPerAp, grade.ap > 0 ? Math.round((v / grade.ap) * 10) / 10 : 0)
        by.set(el, row)
      }
    }
    const elements = DAMAGE_ELEMENTS.flatMap(el => (by.has(el) ? [by.get(el)!] : []))
    const most = Math.max(0, ...elements.map(e => e.spells))
    const contenders = elements.filter(e => e.spells === most && most > 0)
    const top = Math.max(0, ...contenders.map(e => e.bestPerAp))
    const leaders = contenders.filter(e => e.bestPerAp >= top * 0.85).map(e => e.element)
    return { level, elements, leaders }
  })
}

export type SpellSummary = {
  id: number
  name: string
  description?: string
  image: string | null
  /** Level the spell is learnt at (its first grade). */
  unlock: number | null
  /** Level its last grade comes at. */
  maxGradeAt: number | null
  grade: number
  ap: number
  minRange: number
  maxRange: number
  maxPerTurn: number
  critChance: number
  damage: Partial<Record<DamageElement, number>>
  perAp: number
  /** Effects other than damage, shown as words (push, AP/MP removal, …). */
  kinds: string[]
  buffs: string[]
}

const OTHER_KINDS = ['push', 'ap', 'mp', 'ap_gain', 'mp_gain', 'erosion', 'heal_mod'] as const

export function summarize(spell: AppSpell, unlock: number[] | undefined): SpellSummary {
  const top = spell.levels[spell.levels.length - 1]
  const damage = top ? gradeDamage(top) : {}
  const kinds = OTHER_KINDS.filter(k => top?.effects.some(e => e.kind === k && !e.display))
  return {
    id: spell.id,
    name: spell.name,
    ...(spell.description ? { description: spell.description } : {}),
    image: spell.image_url,
    unlock: unlock?.[0] ?? null,
    maxGradeAt: unlock?.[unlock.length - 1] ?? null,
    grade: top?.grade ?? 1,
    ap: top?.ap ?? 0,
    minRange: top?.minRange ?? 0,
    maxRange: top?.maxRange ?? 0,
    maxPerTurn: top?.maxPerTurn ?? 0,
    critChance: top?.critChance ?? 0,
    damage,
    perAp: top ? damagePerAp(spell, top, damage) : 0,
    kinds: [...kinds],
    buffs: top?.buffs ?? [],
  }
}

/** Base/variant pairs in the order a character learns them. */
export function spellPairs(spells: AppSpell[], pairs: [number, number][], unlock: Record<number, number[]>): [SpellSummary, SpellSummary][] {
  const byId = new Map(spells.map(s => [s.id, s]))
  return pairs
    .flatMap(([a, b]) => {
      const base = byId.get(a)
      const variant = byId.get(b)
      return base && variant ? [[summarize(base, unlock[a]), summarize(variant, unlock[b])] as [SpellSummary, SpellSummary]] : []
    })
    .sort((x, y) => (x[0].unlock ?? 999) - (y[0].unlock ?? 999) || x[0].id - y[0].id)
}
