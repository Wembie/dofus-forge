import { ITEM_PASSIVES, clampControl, controlBonus, controlMax, controlRoom, grantedPassiveIds, sanitizePassiveState, type PassiveBonus, type PassiveStat, type PassiveState } from '@/engine/passives.ts'
import { LEGENDARY_BONUSES, legendaryBonusOf, legendaryStatBonus, type LegendaryBonus } from '@/engine/petLegendary.ts'
import type { AppItem } from '@/data/loaders.ts'

// Combat passives in La Forjadora. The page resolves every passive item's
// bonus for the chosen assumption once per forge and sends it as plain
// effects; the engine adds them to the item's own stats when it starts, so
// counting passives costs nothing per evaluated build.

export type ForgePassiveMode = 'off' | 'max' | 'planner'
export const PASSIVE_MODES: ForgePassiveMode[] = ['off', 'max', 'planner']

export type PassiveEffects = { id: number; effects: { stat: string; min: number; max: number }[] }

// Passive stats an order can ask for, as the item effect names the engine
// reads. Final damage and target vulnerability are damage multipliers, not
// order stats, so they never change which build wins.
const EFFECT_NAME: Partial<Record<PassiveStat, string>> = {
  ap: 'AP', mp: 'MP', power: 'Power', damage: 'Damage', critChance: '% Critical',
  pushbackDamage: 'Pushback Damage', dodge: 'Dodge', lock: 'Lock',
  apReduction: 'AP Reduction', mpReduction: 'MP Reduction', apParry: 'AP Parry', mpParry: 'MP Parry',
  meleeDamagePercent: '% Melee Damage', rangedDamagePercent: '% Ranged Damage', spellDamagePercent: '% Spell Damage',
  strength: 'Strength', intelligence: 'Intelligence', chance: 'Chance', agility: 'Agility', range: 'Range',
  neutralResPercent: '% Neutral Resistance', earthResPercent: '% Earth Resistance', fireResPercent: '% Fire Resistance',
  waterResPercent: '% Water Resistance', airResPercent: '% Air Resistance',
}

let maxState: PassiveState | null = null

/**
 * Every passive at its best case: full stacks, first case (or turn 1). A
 * stack that only takes away is best at none.
 * Shared stacks ("5 times, shared between elements") are handed out one at
 * a time, so they spread over every element instead of piling on the first.
 */
export function maxPassiveState(): PassiveState {
  if (maxState) return maxState
  const state: PassiveState = {}
  for (const controls of ITEM_PASSIVES.values()) {
    for (const c of controls) if (c.kind === 'choice') state[c.id] = 1
    const stacks = controls.filter(c => c.kind === 'stacks' && Object.values(c.perStack).some(v => v > 0))
    for (let added = true; added;) {
      added = false
      for (const c of stacks) {
        const now = state[c.id] ?? 0
        if (controlRoom(c, state) > now) { state[c.id] = now + 1; added = true }
      }
    }
  }
  maxState = state
  return state
}

/** The passive settings La Forjadora counts for a mode. */
export function forgePassiveState(mode: ForgePassiveMode, planner: PassiveState): PassiveState {
  if (mode === 'max') return maxPassiveState()
  if (mode === 'planner') return sanitizePassiveState(planner)
  return {}
}

const CONTROLS = new Map([...ITEM_PASSIVES.values()].flat().map(c => [c.id, c]))

/** The Forge's own setting for single passives, by control id (0 turns one off). */
export function sanitizeOverrides(raw: unknown): Record<string, number> {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, number> = {}
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const control = CONTROLS.get(id)
    if (control && typeof v === 'number' && Number.isFinite(v)) out[id] = clampControl(control, v)
  }
  return out
}

/** A mode's passive settings with the player's own setting of single passives on top. */
export function withOverrides(base: PassiveState, overrides: Record<string, number>): PassiveState {
  if (Object.keys(overrides).length === 0) return base
  return sanitizePassiveState({ ...base, ...overrides })
}

/** All configurable effects, including combat multipliers the order cannot optimize. */
export function forgePassiveBonus(id: number, state: PassiveState): PassiveBonus {
  const total: PassiveBonus = {}
  for (const c of ITEM_PASSIVES.get(id) ?? []) {
    for (const [k, v] of Object.entries(controlBonus(c, state[c.id] ?? 0)) as [PassiveStat, number][]) {
      total[k] = (total[k] ?? 0) + v
    }
  }
  for (const k of Object.keys(total) as PassiveStat[]) if (total[k] === 0) delete total[k]
  return total
}

/** The part of one item's passive bonus under `state` that an order can ask for. */
export function orderPassiveBonus(id: number, state: PassiveState): PassiveBonus {
  return Object.fromEntries(Object.entries(forgePassiveBonus(id, state)).filter(([k]) => EFFECT_NAME[k as PassiveStat]))
}

/**
 * Each passive item's total bonus under `state`, as engine effects (items
 * adding nothing, and the ones the player left out, are skipped).
 */
export function forgePassiveEffects(state: PassiveState, excluded: ReadonlySet<number> = new Set()): PassiveEffects[] {
  const out: PassiveEffects[] = []
  for (const id of ITEM_PASSIVES.keys()) {
    if (excluded.has(id)) continue
    const effects = (Object.entries(orderPassiveBonus(id, state)) as [PassiveStat, number][])
      .map(([k, v]) => ({ stat: EFFECT_NAME[k]!, min: v, max: v }))
    if (effects.length) out.push({ id, effects })
  }
  return out
}

/** Where a passive item is listed in the order: Dofus, Prysmaradites or legendary gear. */
export type PassiveSection = 'dofus' | 'prysmaradite' | 'legendary'
export const PASSIVE_SECTIONS: PassiveSection[] = ['dofus', 'prysmaradite', 'legendary']

export function passiveSection(item: AppItem): PassiveSection {
  if (item.slot !== 'dofus') return 'legendary'
  return item.type === 'Prysmaradite' ? 'prysmaradite' : 'dofus'
}

let orderItems: number[] | null = null

/** Items with an order-stat bonus in the default max case (legacy beta picker). */
export function orderPassiveItems(): number[] {
  orderItems ??= forgePassiveEffects(maxPassiveState()).map(p => p.id)
  return orderItems
}

/** Every item with configurable passive effects, regardless of the order's available stats. */
export function forgePassiveItems(): number[] {
  return [...ITEM_PASSIVES.keys()]
}

/** Saved list of left-out passive items (untrusted: localStorage). */
export function sanitizeExcluded(raw: unknown): number[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((id): id is number => Number.isSafeInteger(id) && ITEM_PASSIVES.has(id)))]
}

/** Saved list of companion legendary bonuses the player is open to trying
 * (untrusted: localStorage): unknown ids, and ones with no stat effect
 * (nothing for the Forge to compare), are dropped. */
export function sanitizeLegendaryCandidates(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  return [...new Set(raw.filter((id): id is string => typeof id === "string" && !!legendaryBonusOf(id)?.control))]
}

/** The settings of the given items' passives (and of the Dofus their sets grant), to carry into the planner with a loaded build. */
export function passiveStateFor(
  state: PassiveState, itemIds: Iterable<number>, excluded: ReadonlySet<number> = new Set(),
  sets: Parameters<typeof grantedPassiveIds>[1] = [],
): PassiveState {
  const ids = [...new Set(itemIds)]
  return Object.fromEntries([...ids, ...grantedPassiveIds(ids, sets)].flatMap(id =>
    (ITEM_PASSIVES.get(id) ?? []).map(control => [control.id, excluded.has(id) ? 0 : state[control.id] ?? 0]),
  ))
}

export type RankedLegendaryBonus = { bonus: LegendaryBonus; value: number; score: number; parts: PassiveBonus }

/**
 * The legendary bonuses an order can actually ask for (the same order-stat
 * filter as EFFECT_NAME — final damage ones like Kanig/Boowolf never show
 * here, same reason legendary gear's don't), ranked by how much each is
 * worth toward the order's current weighted goals. A choice bonus (e.g.
 * Bwork: melee or ranged) is scored at its better-fitting option.
 */
export function rankLegendaryBonuses(reqs: readonly { stat: string; weight: number }[]): RankedLegendaryBonus[] {
  const weight = new Map(reqs.map(r => [r.stat, r.weight]))
  const score = (b: PassiveBonus) =>
    (Object.entries(b) as [PassiveStat, number][]).reduce((s, [k, v]) => s + (weight.get(k) ?? 0) * v, 0)
  const out: RankedLegendaryBonus[] = []
  for (const bonus of LEGENDARY_BONUSES) {
    if (!bonus.control) continue
    let best: { value: number; parts: PassiveBonus; score: number } | null = null
    for (let v = 1; v <= controlMax(bonus.control); v++) {
      const parts = legendaryStatBonus({ id: bonus.id, value: v })
      if (Object.keys(parts).length === 0) continue
      const s = score(parts)
      if (!best || s > best.score) best = { value: v, parts, score: s }
    }
    // Every bonus with a stat is offered; the order only decides the ranking.
    if (best) out.push({ bonus, value: best.value, parts: best.parts, score: best.score })
  }
  return out.sort((a, b) => b.score - a.score)
}

/**
 * The picked pet bonuses as the engine takes them: every setting of each
 * (Bwork melee or ranged, Kanig 5/10/15%), its stats as plain effects and
 * its % final damage apart. The engine tries them on each build wearing a
 * Pet or Petsmount and keeps the one that build gains most from.
 */
export function petBonusWire(ids: readonly string[]): { id: string; value: number; effects: { stat: string; min: number; max: number }[]; finalDamage: number }[] {
  return ids.flatMap(id => {
    const bonus = legendaryBonusOf(id)
    if (!bonus?.control) return []
    return Array.from({ length: controlMax(bonus.control) }, (_, i) => {
      const parts = legendaryStatBonus({ id, value: i + 1 })
      const effects = (Object.entries(parts) as [PassiveStat, number][])
        .filter(([k]) => EFFECT_NAME[k])
        .map(([k, n]) => ({ stat: EFFECT_NAME[k]!, min: n, max: n }))
      return { id, value: i + 1, effects, finalDamage: parts.finalDamagePercent ?? 0 }
    }).filter(b => b.effects.length > 0 || b.finalDamage > 0)
  })
}

/** A pet bonus's % final damage (Kanig, Boowolf), which the engine's stat sheet leaves out. */
export function petFinalDamage(pick: { id: string; value: number } | null | undefined): number {
  return pick ? legendaryStatBonus(pick).finalDamagePercent ?? 0 : 0
}
