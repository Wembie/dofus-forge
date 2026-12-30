// Pure spell/weapon damage helpers shared between SpellsPanel.tsx (the
// normal spell/weapon cards) and the PvP arena (pvp/PvpArena.tsx). Kept
// dependency-free (no React) so both can import it without a cycle.
import type { AppSpell, AppSpellElement, AppSpellEffect, AppSpellEffectKind, AppSpellCondition, AppSpellLevel } from '@/data/spellLoaders.ts'
import type { StatBlock } from '@/engine/types.ts'
import type { DamageMods } from './spellDamage.ts'

/**
 * The highest grade of a spell a character of this level has learnt; null while it is
 * still locked. Each spell has its own levels (spell data without them counts as learnt).
 */
export function learntLevel(spell: AppSpell, characterLevel: number): AppSpellLevel | null {
  return spell.levels.filter(l => (l.minLevel ?? 1) <= characterLevel).at(-1) ?? null
}

export const ELEM_COLOR: Record<AppSpellElement, string> = {
  earth:   'var(--earth)',
  fire:    'var(--fire)',
  water:   'var(--water)',
  air:     'var(--air)',
  neutral: 'var(--neutral)',
  mixed:   'var(--gold)',
}

export const WEAPON_ATTACK_STAT: Record<string, Exclude<AppSpellElement, 'mixed'>> = {
  'Neutral damage': 'neutral',
  'Earth damage':   'earth',
  'Fire damage':    'fire',
  'Water damage':   'water',
  'Air damage':     'air',
  'Earth steal':    'earth',
  'Fire steal':     'fire',
  'Water steal':    'water',
  'Air steal':      'air',
  'Neutral steal':  'neutral',
}
export const IS_STEAL = (stat: string) => stat.includes('steal') || stat.includes('Steal')

export function fmtRange(min: number, max: number): string {
  return min === max ? String(min) : `${min}–${max}`
}

/**
 * Which of % Melee / % Ranged Damage applies; null for a self-cast (range 0).
 * In the game the distance to the target decides (2 cells or more is ranged), so an
 * attack that reaches that far counts as ranged: a minimum of 0 only means it can
 * also be cast on oneself.
 */
export function rangeKind(maxRange: number): 'melee' | 'ranged' | null {
  if (maxRange === 0) return null
  return maxRange <= 1 ? 'melee' : 'ranged'
}

export function rangePct(maxRange: number, stats: StatBlock): number {
  const kind = rangeKind(maxRange)
  return kind === 'melee' ? stats.meleeDamagePercent : kind === 'ranged' ? stats.rangedDamagePercent : 0
}

/** Stable string key for an effect's condition — `undefined` groups separately from any
 * condition, and each condition kind is distinguished by its own parameter (a `low_target_hp`
 * at 50% is a different branch from one at 30%; a `state` is distinguished by its id, not its
 * display label, which can repeat across languages/states). */
export function conditionKey(c: AppSpellCondition | undefined): string {
  if (!c) return ''
  if (c.kind === 'shield') return 'shield'
  if (c.kind === 'low_target_hp') return `low_target_hp:${c.threshold}`
  return `state:${c.id}`
}

export const sameCondition = (a: AppSpellCondition | undefined, b: AppSpellCondition | undefined): boolean =>
  conditionKey(a) === conditionKey(b)

const DAMAGE_KINDS = new Set<AppSpellEffectKind>(['damage', 'steal', 'poison'])

// Keep first occurrence of each (condition+element+kind+min+max) group.
// Removes duplicates that arise from multi-hit AoE (same value applied to N cells)
// and from charge mechanics where the same hit repeats (e.g. Tyrannical Arrow).
export function dedupEffects(effects: AppSpellEffect[]): AppSpellEffect[] {
  return dedupPairs(effects.map(e => ({ e, crit: undefined }))).map(p => p.e)
}

const effectKey = (e: AppSpellEffect) =>
  `${conditionKey(e.condition)}|${e.delayed ?? 0}|${e.element}|${e.best ?? ''}|${e.kind}|${e.min}|${e.max}|${e.hits ?? 1}`

/** A line with its critical twin; undefined when the critical has none for it. */
export type EffectPair = { e: AppSpellEffect; crit: AppSpellEffect | undefined }

function dedupPairs(pairs: EffectPair[]): EffectPair[] {
  const seen = new Set<string>()
  return pairs.filter(({ e, crit }) => {
    if (e.kind === 'spell_buff') return true
    const key = effectKey(e) + (crit ? `/${effectKey(crit)}` : '')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * A level's lines without repeats, each with its critical twin: the line of the same
 * condition, element, kind and moment, in the order the game lists them. A line the
 * critical lists a different number of times gets none, as which is which is unknown.
 */
export function effectPairs(effects: AppSpellEffect[], critEffects: AppSpellEffect[] = []): EffectPair[] {
  const slot = (e: AppSpellEffect) =>
    `${conditionKey(e.condition)}|${e.element}|${e.best ?? ''}|${e.kind}|${e.delayed ?? 0}|${Boolean(e.display)}|${e.hits ?? 1}`
  const inSlot = (list: AppSpellEffect[], key: string) => list.filter(e => DAMAGE_KINDS.has(e.kind) && slot(e) === key)
  return dedupPairs(effects.map(e => {
    if (!DAMAGE_KINDS.has(e.kind)) return { e, crit: undefined }
    const key = slot(e)
    const lines = inSlot(effects, key)
    const twins = inSlot(critEffects, key)
    return { e, crit: lines.length === twins.length ? twins[lines.indexOf(e)] : undefined }
  }))
}

/**
 * Leaves out a damage line equal to a steal line: one cast deals one or the other, never
 * both (Eliotrope's hits steal through a portal; Affliction steals only from some targets).
 */
export function dropStealTwins<T>(lines: T[], effectOf: (line: T) => AppSpellEffect): T[] {
  const same = (a: AppSpellEffect, b: AppSpellEffect) =>
    a.element === b.element && a.best === b.best && a.min === b.min && a.max === b.max && (a.hits ?? 1) === (b.hits ?? 1)
  const steals = lines.map(effectOf).filter(e => e.kind === 'steal')
  return lines.filter(l => effectOf(l).kind !== 'damage' || !steals.some(s => same(s, effectOf(l))))
}

/**
 * A charge/discharge spell (e.g. Devouring Arrow): a "charge" (steal) phase builds up,
 * then a later "discharge" (damage) phase pays it out. Requires more than one tier in at
 * least one of the two kinds — a dual steal+damage spell with exactly one tier each (e.g.
 * Crobak Call: "steals HP from enemies or heals allies", same value on both) is not a charge
 * mechanic, just two simultaneous effects, and must not be excluded from the Σ total or
 * labeled "Spell Discharge".
 */
export function hasDescargaPattern(effects: { kind: AppSpellEffectKind }[]): boolean {
  const stealCount  = effects.filter(e => e.kind === 'steal').length
  const damageCount = effects.filter(e => e.kind === 'damage').length
  if (stealCount < 1 || damageCount < 1 || (stealCount <= 1 && damageCount <= 1)) return false
  return effects.findIndex(e => e.kind === 'damage') > effects.findIndex(e => e.kind === 'steal')
}

/**
 * Two effects of the same kind with different (min, max) are mutually-exclusive outcomes —
 * a charge-tier payout (Devouring Arrow's 3 discharge tiers) or a random draw (Ecaflip's
 * Topkaj: one of 7/10/13 Fire damage per cast, never all three) — never simultaneous hits.
 * Scanned across all 19 classes: no spell legitimately sums distinct same-kind values, so
 * their Σ must be suppressed rather than added together. A best-element line and a
 * worst-element one (Supernova) do land together, so each counts apart.
 */
export function hasTieredOutcomes(effects: { kind: AppSpellEffectKind; min: number; max: number; best?: 'best' | 'worst' }[]): boolean {
  const seen = new Map<string, Set<string>>()
  for (const e of effects) {
    const key = `${e.kind}|${e.best ?? ''}`
    const set = seen.get(key) ?? new Set<string>()
    set.add(`${e.min}-${e.max}`)
    seen.set(key, set)
  }
  return [...seen.values()].some(set => set.size >= 2)
}

/**
 * Keeps only the first (lowest, as the data lists tiers ascending) effect of each
 * (kind, element) pair — used where a single deterministic number is needed (the PvP arena's
 * one-hit estimate) instead of a per-tier breakdown. Must run after `dedupEffects`: anything
 * still duplicated on (kind, element) at that point is, by elimination, a distinct tier
 * (see `hasTieredOutcomes`), never an exact duplicate. This picks the base/uncharged tier —
 * it does not attempt to model which charge level a charge/discharge spell (e.g. Devouring
 * Arrow) would actually be at, which the dedicated "Descarga" breakdown in SpellsPanel exists
 * to show instead of collapsing to one number.
 */
export function collapseTieredOutcomes<T extends { kind: AppSpellEffectKind; element: string; best?: 'best' | 'worst' }>(effects: T[]): T[] {
  const seen = new Set<string>()
  return effects.filter(e => {
    const key = `${e.kind}|${e.element}|${e.best ?? ''}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * What each charge level of a self-charging spell adds to its base hit, ascending; empty
 * for a spell that does not charge itself.
 */
export function chargeBonuses(effects: AppSpellEffect[], spellId: number): number[] {
  const buffs = effects.filter(e => e.kind === 'spell_buff' && e.spellId === spellId).sort((a, b) => (a.stack ?? 0) - (b.stack ?? 0))
  if (!buffs.length) return []
  // Explicit stack levels (Punitive Arrow: stack 1, stack 2). When they all share the same
  // value it is a bonus per stack (Atonement Arrow: 36 per 2 stacks, so 72 at 4).
  const explicit = buffs.filter(b => (b.stack ?? 0) >= 1)
  if (explicit.length) {
    const allSame = explicit.every(b => b.min === explicit[0].min)
    const baseStack = allSame ? Math.min(...explicit.map(b => b.stack ?? 1)) : 1
    return explicit.map(b => (allSame ? b.min * ((b.stack ?? 1) / baseStack) : b.min))
  }
  // One charge per cast (Frozen Arrow), up to the limit the game states; without one, the
  // turns the charge lasts, three at most.
  const [{ min, turns = 0, maxStack }] = buffs
  const levels = maxStack ?? (turns > 0 ? Math.min(turns, 3) : 3)
  return Array.from({ length: levels }, (_, i) => min * (i + 1))
}

/** % Spell Damage plus % Ranged / % Melee for a spell cast at this range. */
export function spellMods(stats: StatBlock, maxRange: number): DamageMods {
  return { kindPct: stats.spellDamagePercent, rangePct: rangePct(maxRange, stats), range: rangeKind(maxRange) ?? undefined }
}

/** % Weapon Damage plus % Ranged / % Melee for a weapon with this range. */
export function weaponMods(stats: StatBlock, maxRange: number): DamageMods {
  return { kindPct: stats.weaponDamagePercent, rangePct: rangePct(maxRange, stats), range: rangeKind(maxRange) ?? undefined }
}
