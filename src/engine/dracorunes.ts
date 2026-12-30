import type { AppEffect, AppItem } from '../data/loaders.ts'
import { flattenRunes } from './runes.ts'
import { WEAPON_ATTACK_IDS } from './statMap.ts'

export const ELEMENTS = ['earth', 'fire', 'water', 'air'] as const
export type Element = typeof ELEMENTS[number]
export type ResistanceElement = Element | 'neutral'
export type Dracorune =
  | { kind: 'element'; from: Element; to: Element }
  | { kind: 'ivory'; from: ResistanceElement; to: ResistanceElement }
  | { kind: 'ebony' }
export type AppliedDracorune = { itemId: number; rune: Dracorune }
export type DracoruneMap = Record<string, AppliedDracorune>

const PREFIX = { earth: 'Earth', fire: 'Fire', water: 'Water', air: 'Air', neutral: 'Neutral' } as const
const CHARACTERISTIC = { earth: 'Strength', fire: 'Intelligence', water: 'Chance', air: 'Agility' } as const
// Elemental damage stats appear in real item data with both casings
// ('Air Damage' and 'Air damage' — see statMap.ts); match either.
const damageNames = (el: Element) => [`${PREFIX[el]} Damage`, `${PREFIX[el]} damage`]
export const DRACORUNE_IDS = { air: 31564, fire: 31565, water: 31566, earth: 31569, ivory: 31571, ebony: 31573 } as const
const DRACORUNE_VETO_EFFECT_ID = 539
const LEGACY_VETO_LABELS = new Set(['Dracorune impossible', 'Dracorune not possible'])

export function isDracoruneForbidden(item: Pick<AppItem, 'effects'>): boolean {
  return item.effects.some(effect =>
    effect.effect_id === DRACORUNE_VETO_EFFECT_ID ||
    (effect.effect_id == null && LEGACY_VETO_LABELS.has(effect.stat.replace(/^\[!\]\s*/, ''))),
  )
}

export function combinedEffects(item: AppItem, runes: Record<string, number> = {}): AppEffect[] {
  const effects = item.effects.map(e => ({ ...e }))
  for (const [stat, bonus] of Object.entries(flattenRunes(runes))) {
    const existing = effects.find(e => e.stat === stat && !(item.slot === 'weapon' && WEAPON_ATTACK_IDS.has(e.effect_id ?? -1)))
    if (existing) {
      existing.min += bonus
      existing.max = (existing.max === 0 ? existing.min - bonus : existing.max) + bonus
    } else effects.push({ stat, min: bonus, max: bonus })
  }
  return effects
}

/** What the item should actually show as its own effects once a Dracorune
 * is applied: its own stats, plus whatever the conversion changed. A forged
 * rune's stat that the conversion left untouched (for example a flat spell
 * damage % on a cape being element-converted) is left out: Forjamagia
 * already shows it on its own, so repeating it here would just duplicate
 * that line as if it belonged to the item itself. */
export function dracoDisplayEffects(item: AppItem, runes: Record<string, number>, transformed: AppEffect[]): AppEffect[] {
  const original = combinedEffects(item, runes)
  const key = (rows: AppEffect[], stat: string) => rows.filter(e => e.stat === stat).map(e => `${e.min}|${e.max}`).join(',')
  const changed = new Set([...original, ...transformed].map(e => e.stat).filter(stat => key(original, stat) !== key(transformed, stat)))
  const result = item.effects.filter(e => !changed.has(e.stat))
  for (const stat of changed) result.push(...transformed.filter(e => e.stat === stat))
  return result
}

const best = (e: AppEffect) => e.max !== 0 && e.max > e.min ? e.max : e.min
const attack = (item: AppItem, e: AppEffect) => item.slot === 'weapon' && WEAPON_ATTACK_IDS.has(e.effect_id ?? -1)

export type DracoruneIssue = 'slot' | 'forbidden' | 'same' | 'source' | 'target' | 'target_rune'

export function dracoruneIssue(item: AppItem, runes: Record<string, number>, rune: Dracorune): DracoruneIssue | null {
  if (!['hat', 'cape', 'amulet', 'ring', 'belt', 'boots', 'weapon', 'shield'].includes(item.slot)) return 'slot'
  if (isDracoruneForbidden(item)) return 'forbidden'
  const native = item.effects.filter(e => !attack(item, e))
  const passive = combinedEffects(item, runes).filter(e => !attack(item, e))
  if (rune.kind === 'ebony') return passive.some(e => ELEMENTS.some(el => CHARACTERISTIC[el] === e.stat || damageNames(el).includes(e.stat)) && best(e) > 0) ? null : 'source'
  if (rune.from === rune.to) return 'same'
  const names = (el: ResistanceElement) => rune.kind === 'ivory'
    ? [`${PREFIX[el]} Resistance`, `% ${PREFIX[el]} Resistance`]
    : [CHARACTERISTIC[el as Element], ...damageNames(el as Element)]
  if (!passive.some(e => names(rune.from).includes(e.stat) && best(e) !== 0)) return 'source'
  if (native.some(e => names(rune.to).includes(e.stat) && best(e) !== 0)) return 'target'
  // The devblog says "by default". Keep exo-only targets out of the lab's
  // results until their interaction has been observed in the actual game.
  if (passive.some(e => names(rune.to).includes(e.stat) && best(e) !== 0)) return 'target_rune'
  return null
}

export function transformDracorune(item: AppItem, runes: Record<string, number>, rune: Dracorune): AppEffect[] | null {
  if (!validDracorune(rune) || dracoruneIssue(item, runes, rune)) return null
  const effects = combinedEffects(item, runes)
  const passive = effects.filter(e => !attack(item, e))
  if (rune.kind === 'ebony') {
    const stats = passive.filter(e => ELEMENTS.some(el => CHARACTERISTIC[el] === e.stat) && best(e) > 0)
    const damage = passive.filter(e => ELEMENTS.some(el => damageNames(el).includes(e.stat)) && best(e) > 0)
    if (!stats.length && !damage.length) return null
    const removed = new Set([...stats, ...damage])
    const next = effects.filter(e => !removed.has(e))
    for (const [stat, rows] of [['Power', stats], ['Damage', damage]] as const) {
      if (!rows.length) continue
      const value = Math.floor(Math.max(...rows.map(best)) * 7 / 10)
      const existing = next.find(e => e.stat === stat && !attack(item, e))
      if (existing) { existing.min += value; existing.max = (existing.max || existing.min - value) + value }
      else next.push({ stat, min: value, max: value })
    }
    return next
  }
  if (rune.from === rune.to) return null
  const names = (el: ResistanceElement) => rune.kind === 'ivory'
    ? [`${PREFIX[el]} Resistance`, `% ${PREFIX[el]} Resistance`]
    : [CHARACTERISTIC[el as Element], ...damageNames(el as Element)]
  const source = names(rune.from), target = names(rune.to)
  if (!passive.some(e => source.includes(e.stat) && best(e) !== 0) || passive.some(e => target.includes(e.stat) && best(e) !== 0)) return null
  return effects.map(e => {
    const index = source.indexOf(e.stat)
    // IDs and formatted labels describe the old stat; retaining them would
    // make filters and icons identify a transformed line as its source.
    return index >= 0 && !attack(item, e) ? { stat: target[index], min: e.min, max: e.max } : e
  })
}

/**
 * Every stat a line of `stat` can end up as on an item under `rune`: itself,
 * the converted stat when the rune moves it, or the Power and Damage an Ebony
 * turns characteristics and elemental damage into. Adding a rune to `stat`
 * changes nothing outside this list, so a caller that only cares about some
 * stats can skip the conversion when none of these is one of them.
 */
export function dracoruneTouches(stat: string, rune: Dracorune): string[] {
  if (rune.kind === 'ebony') return [stat, 'Power', 'Damage']
  const names = (el: ResistanceElement) => rune.kind === 'ivory'
    ? [`${PREFIX[el]} Resistance`, `% ${PREFIX[el]} Resistance`]
    : [CHARACTERISTIC[el as Element], ...damageNames(el as Element)]
  const index = names(rune.from).indexOf(stat)
  return index >= 0 ? [stat, names(rune.to)[index]] : [stat]
}

export type DracoruneRole = { role: 'free' } | { role: 'target' } | { role: 'ebony' } | { role: 'source'; to: string }

/**
 * How `rune` treats a line of `stat`: left alone ('free': the conversion
 * neither moves it nor reads it to decide whether it applies), moved to `to`
 * ('source'), the stat it converts into ('target'), or folded by an Ebony.
 */
export function dracoruneRole(stat: string, rune: Dracorune): DracoruneRole {
  if (rune.kind === 'ebony') return stat !== 'Power' && stat !== 'Damage' && !ELEMENTS.some(el => CHARACTERISTIC[el] === stat || damageNames(el).includes(stat)) ? { role: 'free' } : { role: 'ebony' }
  const names = (el: ResistanceElement) => rune.kind === 'ivory'
    ? [`${PREFIX[el]} Resistance`, `% ${PREFIX[el]} Resistance`]
    : [CHARACTERISTIC[el as Element], ...damageNames(el as Element)]
  const index = names(rune.from).indexOf(stat)
  if (index >= 0) return { role: 'source', to: names(rune.to)[index] }
  return names(rune.to).includes(stat) ? { role: 'target' } : { role: 'free' }
}

/** Stats an item needs a line of before `rune` can apply to it at all. */
export function dracoruneSources(rune: Dracorune): string[] {
  if (rune.kind === 'ebony') return ELEMENTS.flatMap(el => [CHARACTERISTIC[el], ...damageNames(el)])
  return rune.kind === 'ivory'
    ? [`${PREFIX[rune.from]} Resistance`, `% ${PREFIX[rune.from]} Resistance`]
    : [CHARACTERISTIC[rune.from as Element], ...damageNames(rune.from as Element)]
}

/** The Dracorune item (air/water/earth/fire/ivory/ebony) a conversion actually
 * applies — the destination element for an 'element' conversion, its own kind otherwise. */
export function dracoruneShownKind(rune: Dracorune): keyof typeof DRACORUNE_IDS {
  return rune.kind === 'element' ? rune.to : rune.kind
}

export function validDracorune(raw: unknown): raw is Dracorune {
  if (!raw || typeof raw !== 'object') return false
  const r = raw as Record<string, unknown>
  if (r.kind === 'ebony') return true
  const elements: readonly unknown[] = r.kind === 'element' ? ELEMENTS : r.kind === 'ivory' ? [...ELEMENTS, 'neutral'] : []
  return elements.includes(r.from) && elements.includes(r.to) && r.from !== r.to
}

/** A saved build's Dracorunes (snapshot `dr`). */
export type SavedDracorunes = Record<string, { i: number; k: string; f?: string; t?: string }>

/**
 * The conversions a saved build applies, under the planner's own rules: only
 * on the item still worn in that slot, with a valid rune, and never on an
 * item the game marks incompatible. Read-only views (build page, cards,
 * compare, share image) must apply these, not the planner's staged ones.
 */
export function savedDracorunes(
  dr: SavedDracorunes | undefined,
  equipped: Partial<Record<string, number>>,
  itemById: (id: number) => Pick<AppItem, 'effects'> | undefined,
): DracoruneMap {
  const applied: DracoruneMap = {}
  for (const [slot, entry] of Object.entries(dr ?? {})) {
    const rune = entry.k === 'ebony' ? { kind: 'ebony' } : { kind: entry.k, from: entry.f, to: entry.t }
    const item = itemById(entry.i)
    if (equipped[slot] !== entry.i || !validDracorune(rune) || !item || isDracoruneForbidden(item)) continue
    applied[slot] = { itemId: entry.i, rune }
  }
  return applied
}
