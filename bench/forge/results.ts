// What the bench keeps from one run: the Rust runner's raw lines
// (rust-optimizer/tests/forge_bench.rs) turned into readable results, with
// item names and Dracorune variants resolved to the real item.
import type { Dracorune } from '@/engine/dracorunes.ts'
import type { Pin } from './catalog.ts'
import type { Group, Scenario, Tier } from './scenario.ts'
import type { Variant } from './prepare.ts'

/** One build as forge_bench.rs describes it. */
export type RawBuild = {
  score: number
  meetsRequired: boolean
  requirementsMet: number
  requirementsTotal: number
  equipped: Record<string, number>
  exo: Record<string, string>
  runes: Record<string, { stat: string; value: number }>
  /** Characteristic points the Forge spent, and the ones it scrolled. */
  allocated?: Record<string, number>
  scrolled?: Record<string, boolean>
  stats: Record<string, number>
}

/** One line of BENCH_OUTPUT: one seed of one order. */
export type RawRun = {
  id: string
  seed: number
  initMs: number
  searchMs: number
  totalMs: number
  evaluations: number
  firstValid: { generation: number; ms: number; temper?: true } | null
  /** When the final best valid score first showed up (to the nearest sync of the Forges). */
  bestAtMs?: number | null
  checkpoints: { generation: number; ms: number; bestScore: number | null; bestValidScore: number | null; requirementsMet: number | null }[]
  best: RawBuild | null
  bestValid: RawBuild | null
  topScores: number[]
  reference: { result: RawBuild | null; unreachable: string[] } | null
  verifyErrors: string[]
}

export type BuildItem = { slot: string; id: number; name: string; dracorune?: string; fixed?: string }

export type Build = {
  score: number
  valid: boolean
  met: number
  total: number
  stats: Record<string, number>
  items: BuildItem[]
  exo: Record<string, string>
  runes: Record<string, string>
}

export type SeedResult = {
  seed: number
  /** The best build found (valid or not). */
  best: Build | null
  /** Its score when it meets every minimum, else null. */
  validScore: number | null
  /** When the first build meeting every minimum appeared; temper: during the final temper, not at a generation. */
  firstValid: { generation: number; ms: number; temper?: true } | null
  checkpoints: { generation: number; ms: number; score: number | null; validScore: number | null; met: number | null }[]
  ms: { init: number; search: number; total: number }
  evaluations: number
  topScores: number[]
  /** The Explore build scored with the same order. */
  reference: { build: Build | null; unreachable: string[] } | null
  verifyErrors: string[]
}

export type ScenarioResult = {
  id: string
  group: Group
  tier: Tier
  title: string
  class: string
  level: number
  seeds: SeedResult[]
}

export type BenchRun = {
  tier: Tier
  pin: Pin
  /** Generations each seed runs, then the final tempering. */
  generations: number
  date: string
  /** The commit the engine was built from (informational). */
  engine: string
  scenarios: ScenarioResult[]
}

const ELEMENT_NAMES: Record<string, string> = { neutral: 'Neutral', earth: 'Earth', fire: 'Fire', water: 'Water', air: 'Air' }

export function dracoruneLabel(rune: unknown): string {
  const r = rune as Dracorune
  if (r?.kind === 'ebony') return 'Ebony'
  if (r?.kind === 'ivory') return `Ivory ${ELEMENT_NAMES[r.from] ?? r.from}→${ELEMENT_NAMES[r.to] ?? r.to}`
  if (r?.kind === 'element') return `${ELEMENT_NAMES[r.from] ?? r.from}→${ELEMENT_NAMES[r.to] ?? r.to}`
  return 'Dracorune'
}

const SLOT_ORDER = ['weapon', 'hat', 'cape', 'amulet', 'ring1', 'ring2', 'belt', 'boots', 'shield', 'companion', 'dofus1', 'dofus2', 'dofus3', 'dofus4', 'dofus5', 'dofus6']
const slotRank = (slot: string) => { const i = SLOT_ORDER.indexOf(slot); return i < 0 ? SLOT_ORDER.length : i }

export function toBuild(raw: RawBuild, names: Map<number, string>, variants: Record<number, Variant>): Build {
  const items = Object.entries(raw.equipped)
    .sort(([a], [b]) => slotRank(a) - slotRank(b))
    .map(([slot, id]): BuildItem => {
      const variant = variants[id]
      const realId = variant?.realId ?? id
      return { slot, id: realId, name: names.get(realId) ?? `#${realId}`, ...(variant && { dracorune: dracoruneLabel(variant.rune) }), ...(variant?.fixed && { fixed: variant.fixed }) }
    })
  return {
    score: raw.score,
    valid: raw.meetsRequired,
    met: raw.requirementsMet,
    total: raw.requirementsTotal,
    stats: raw.stats,
    items,
    exo: raw.exo,
    runes: Object.fromEntries(Object.entries(raw.runes).map(([slot, r]) => [slot, `${r.value} ${r.stat}`])),
  }
}

const round = (ms: number) => Math.round(ms)

export function toSeedResult(raw: RawRun, names: Map<number, string>, variants: Record<number, Variant>): SeedResult {
  return {
    seed: raw.seed,
    best: raw.best && toBuild(raw.best, names, variants),
    validScore: raw.bestValid?.score ?? null,
    firstValid: raw.firstValid && { generation: raw.firstValid.generation, ms: round(raw.firstValid.ms), ...(raw.firstValid.temper ? { temper: true as const } : {}) },
    checkpoints: raw.checkpoints.map(c => ({ generation: c.generation, ms: round(c.ms), score: c.bestScore, validScore: c.bestValidScore, met: c.requirementsMet })),
    ms: { init: round(raw.initMs), search: round(raw.searchMs), total: round(raw.totalMs) },
    evaluations: raw.evaluations,
    topScores: raw.topScores,
    reference: raw.reference && { build: raw.reference.result && toBuild(raw.reference.result, names, {}), unreachable: raw.reference.unreachable },
    verifyErrors: raw.verifyErrors,
  }
}

export function toScenarioResult(s: Scenario, seeds: SeedResult[]): ScenarioResult {
  return { id: s.id, group: s.group, tier: s.tier, title: s.title, class: s.class, level: s.level, seeds }
}
