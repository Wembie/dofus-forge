// What one bench scenario is: a Forge order as a player would place it, the
// character it is for and, optionally, a real build to measure it against.
import type { DofusClass } from '@/engine/types.ts'
import type { SlotId } from '@/store/buildStore.ts'
import type { ElemKey } from '@/features/spells/spellDamage.ts'
import type { DamageHit, DofusKind, ExoConfig, OptimizerStatKey, ProLine } from '@/features/optimizer/types.ts'
import type { ForgePassiveMode } from '@/features/optimizer/forgePassives.ts'

export const GROUPS = {
  'pvm-meta':    'PvM meta (stats mode)',
  'pvp-meta':    'PvP meta (stats mode)',
  'damage':      'Damage mode',
  'options':     'Forge options on one order',
  'levels':      'Transition levels',
  'constraints': 'Pinned, banned and locked',
  'edge':        'Edge cases',
  'explore':     'Real builds from Explore',
  'player':      'Player orders (order codes)',
} as const
export type Group = keyof typeof GROUPS

/** quick: every PR that touches the engine (CI). full: before a release or an engine change. */
export type Tier = 'quick' | 'full'

/**
 * One goal: stat, minimum, then optionally the ley — a preset index
 * (0..4 = ¼×, ½×, 1×, 2×, 4× the stat's unit value; default 2 = 1×) or an
 * exact value `{ w }` — a cap and whether the cap is strict.
 */
export type Ley = 0 | 1 | 2 | 3 | 4 | { w: number }
export type Goal = [stat: OptimizerStatKey, minimum: number, ley?: Ley, cap?: number, strict?: boolean]

export type Scenario = {
  id: string
  group: Group
  /** Both tiers run quick scenarios; full runs every one. */
  tier: Tier
  title: string
  /** Why it is here: what it stresses. */
  note?: string
  class: DofusClass
  level: number
  /** The order's goals, or `order` instead. */
  goals?: Goal[]
  /**
   * A Forge order code (f1.…) as "Share order" copies it: its goals, rules,
   * picks and locked pieces are used as they are; `options`, `required`,
   * `banned` and `locked` must then be left out.
   */
  order?: string
  /** Damage mode: average these elements' spells (or `spells`) once every minimum is met. */
  damage?: { hit: DamageHit; elements: ElemKey[]; spells?: number[] }
  /** Order settings that differ from a fresh Forge's defaults. */
  options?: {
    dracorunes?: boolean
    transcendence?: boolean
    exo?: Partial<ExoConfig>
    proExo?: { lines: ProLine[]; max: number }
    passives?: ForgePassiveMode
    legendary?: boolean
    maxLevel?: number
    excludedKinds?: DofusKind[]
    assumeFullyScrolled?: boolean
  }
  required?: number[]
  banned?: number[]
  /** Slots the player keeps, with what they hold. */
  locked?: Partial<Record<SlotId, number>>
  /** A real build (Explore) scored with the same order. */
  reference?: { buildId: string; name: string; equipped: Partial<Record<SlotId, number>> }
}
