// The Forge-computed gear the class guides show: public/data/class-gear.json,
// written by bench/forge/guide.ts (pnpm forge:guides).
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
