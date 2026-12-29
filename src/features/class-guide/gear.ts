// The Forge-computed gear the class guides show: public/data/class-gear.json,
// written by bench/forge/guide.ts (pnpm forge:guides).
import type { BuildSnapshot } from '@/store/buildStore.ts'
import { ALL_SLOTS } from '@/engine/slots.ts'
import { CHARACTERISTICS } from '@/engine/types.ts'
import { forgeSlotRunes } from '@/engine/runes.ts'
import type { Dracorune } from '@/engine/dracorunes.ts'

export { GUIDE_LEVELS } from './analysis.ts'

export type GearElement = 'earth' | 'fire' | 'water' | 'air'

export type GearBuild = {
  /** `<element>-<level>` or `pvp-<element>-200`. */
  id: string
  element: GearElement
  level: number
  pvp: boolean
  /** Minimums met, of the order's. */
  met: number
  total: number
  /** AP, MP, Range, HP and the order's stats, as the Forge computed them. */
  stats: Record<string, number>
  /** Slot -> item id (a Dracorune's real item). */
  equipped: Record<string, number>
  /** Slot -> exo the Forge added ("ap", "mp", "range"). */
  exo: Record<string, string>
  /** Slot -> transcendence rune. */
  runes: Record<string, { stat: string; value: number }>
  /** Slot -> Dracorune, as a build snapshot stores it. */
  dracorunes?: Record<string, { i: number; k: string; f?: string; t?: string }>
  allocated: Record<string, number>
  scrolled: Record<string, boolean>
}

export type GearData = {
  schema: number
  /** Game version and orders the builds were forged for (skip when unchanged). */
  key: string
  gameVersion: string
  /** YYYY-MM-DD. */
  generated: string
  builds: GearBuild[]
}

/**
 * The planner snapshot of one Forge build for a class: its pieces, points,
 * scrolls, exos and transcendence runes as rune maps, and its Dracorunes.
 * Shared by the class guide's "Load in the planner" links and the planner's
 * own "Start from a recommended build" offer.
 */
export function gearSnapshot(b: GearBuild, classId: string): BuildSnapshot {
  const snapshot: BuildSnapshot = {
    v: 1,
    c: classId,
    l: b.level,
    a: CHARACTERISTICS.map(c => b.allocated[c] ?? 0),
    s: CHARACTERISTICS.reduce((mask, c, i) => mask | (b.scrolled[c] ? 1 << i : 0), 0),
    e: ALL_SLOTS.map(slot => b.equipped[slot] ?? null),
  }
  const runes = Object.fromEntries(ALL_SLOTS.flatMap(slot => {
    const map = forgeSlotRunes(b.exo[slot] as Parameters<typeof forgeSlotRunes>[0], b.runes[slot])
    return Object.keys(map).length > 0 ? [[slot, map]] : []
  }))
  if (Object.keys(runes).length > 0) snapshot.r = runes
  if (b.dracorunes) snapshot.dr = b.dracorunes as Record<string, { i: number; k: Dracorune['kind']; f?: string; t?: string }>
  return snapshot
}

/** The elements the data has builds for, in its own order. */
export function gearElements(builds: readonly GearBuild[]): GearElement[] {
  return [...new Set(builds.map(b => b.element))]
}

/** Levels the data has (non-PvP) builds for in this element, lowest first. */
export function gearLevels(builds: readonly GearBuild[], element: GearElement): number[] {
  return [...new Set(builds.filter(b => b.element === element && !b.pvp).map(b => b.level))].sort((a, b) => a - b)
}

/** The bracket a character of this level can wear: the highest one at or
 * below it, or the lowest when the character is below every bracket. */
export function gearBracket(levels: readonly number[], level: number): number | undefined {
  return levels.filter(l => l <= level).at(-1) ?? levels[0]
}
