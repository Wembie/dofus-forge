// A run against the baseline. Quality only: the runner is deterministic, so
// the same engine gives the same builds on every machine and any change in
// quality comes from the engine. Times depend on the machine and are shown,
// never judged.
import type { BenchRun, Build, ScenarioResult, SeedResult } from './results.ts'

/** better: a seed improved and none got worse. broken: a build failed verification. */
export type Verdict = 'better' | 'equal' | 'worse' | 'broken' | 'new'

export type SeedDelta = {
  seed: number
  verdict: Exclude<Verdict, 'new' | 'broken'> | 'new'
  /** Score of the baseline's best build. */
  before: number | null
  /** Score change of the best build (current − baseline). */
  score: number | null
  /** That change in % of the baseline's score (null when it is 0). */
  pct: number | null
  /** Minimums met change. */
  met: number | null
  /** Generations to the first valid build, current − baseline (negative: sooner). */
  firstValid: number | null
  /** The baseline had a valid build and this run has none, or the other way round. */
  validity: 'lost' | 'gained' | null
}

export type ScenarioDelta = { id: string; verdict: Verdict; seeds: SeedDelta[]; notes: string[] }

const EPSILON = 1e-6

/**
 * Orders two results of one seed: a build meeting every minimum beats one
 * that does not, then more minimums met, then a higher score.
 */
export function rankSeed(a: SeedResult, b: SeedResult): number {
  const key = (r: SeedResult) => [r.best?.valid ? 1 : 0, r.best?.met ?? -1, r.best?.score ?? -Infinity] as const
  const [ka, kb] = [key(a), key(b)]
  for (let i = 0; i < ka.length; i++) {
    const d = ka[i] - kb[i]
    if (Math.abs(d) > EPSILON && !Number.isNaN(d)) return Math.sign(d)
  }
  return 0
}

/**
 * A % change only means something between two builds of the same kind: both
 * meeting every minimum or both not, neither scored as illegal (scores past
 * ±1e8 are the illegal and unmet-condition tiers) and a baseline score not 0.
 */
const comparable = (a: Build, b: Build) => a.valid === b.valid && Math.abs(a.score) < 1e8 && Math.abs(b.score) < 1e8 && Math.abs(b.score) > EPSILON

export function compareSeed(current: SeedResult, baseline: SeedResult | undefined): SeedDelta {
  if (!baseline) return { seed: current.seed, verdict: 'new', before: null, score: null, pct: null, met: null, firstValid: null, validity: null }
  const rank = rankSeed(current, baseline)
  const both = current.best && baseline.best
  const cv = current.validScore != null
  const bv = baseline.validScore != null
  const score = both ? current.best!.score - baseline.best!.score : null
  return {
    seed: current.seed,
    verdict: rank > 0 ? 'better' : rank < 0 ? 'worse' : 'equal',
    before: baseline.best?.score ?? null,
    score,
    pct: score != null && comparable(current.best!, baseline.best!) ? (score / Math.abs(baseline.best!.score)) * 100 : null,
    met: both ? current.best!.met - baseline.best!.met : null,
    firstValid: current.firstValid && baseline.firstValid && !current.firstValid.temper && !baseline.firstValid.temper
      ? current.firstValid.generation - baseline.firstValid.generation
      : null,
    validity: cv === bv ? null : cv ? 'gained' : 'lost',
  }
}

export function compareScenario(current: ScenarioResult, baseline: ScenarioResult | undefined): ScenarioDelta {
  const seeds = current.seeds.map(s => compareSeed(s, baseline?.seeds.find(b => b.seed === s.seed)))
  const notes: string[] = []
  const errors = current.seeds.flatMap(s => s.verifyErrors)
  if (errors.length) notes.push(`${errors.length} build(s) failed verification: ${errors[0]}`)
  for (const d of seeds) {
    if (d.validity === 'lost') notes.push(`seed ${d.seed}: no longer meets every minimum`)
    if (d.validity === 'gained') notes.push(`seed ${d.seed}: now meets every minimum`)
    if (d.firstValid != null && d.firstValid !== 0) notes.push(`seed ${d.seed}: first valid build ${Math.abs(d.firstValid)} generations ${d.firstValid < 0 ? 'sooner' : 'later'}`)
  }
  let verdict: Verdict
  if (errors.length) verdict = 'broken'
  else if (!baseline || seeds.every(d => d.verdict === 'new')) verdict = 'new'
  else if (seeds.some(d => d.verdict === 'worse')) verdict = 'worse'
  else if (seeds.some(d => d.verdict === 'better')) verdict = 'better'
  else verdict = 'equal'
  return { id: current.id, verdict, seeds, notes }
}

export type Comparison = {
  deltas: ScenarioDelta[]
  /** Baseline scenarios this run did not include (a full run only). */
  missing: string[]
  /** The baseline was made on other data or with another budget: deltas are meaningless. */
  mismatch: string | null
  counts: Record<Verdict, number>
}

export function compareRuns(current: BenchRun, baseline: BenchRun | null, { partial = false } = {}): Comparison {
  let mismatch: string | null = null
  if (baseline && baseline.pin.commit !== current.pin.commit) mismatch = `baseline data pin ${baseline.pin.gameVersion} (${baseline.pin.commit.slice(0, 8)}) ≠ ${current.pin.gameVersion} (${current.pin.commit.slice(0, 8)})`
  else if (baseline && baseline.generations !== current.generations) mismatch = `baseline ran ${baseline.generations} generations, this run ${current.generations}`
  const usable = mismatch ? null : baseline
  const deltas = current.scenarios.map(s => compareScenario(s, usable?.scenarios.find(b => b.id === s.id)))
  const ran = new Set(current.scenarios.map(s => s.id))
  const missing = partial || !usable ? [] : usable.scenarios.filter(s => !ran.has(s.id)).map(s => s.id)
  const counts: Record<Verdict, number> = { better: 0, equal: 0, worse: 0, broken: 0, new: 0 }
  for (const d of deltas) counts[d.verdict]++
  return { deltas, missing, mismatch, counts }
}

/** Whether two seeds found the same build: same pieces and conversions, same score. */
export function sameBuild(a: SeedResult, b: SeedResult | undefined): boolean {
  if (!a.best || !b?.best) return false
  return rankSeed(a, b) === 0 && JSON.stringify(a.best.items) === JSON.stringify(b.best.items)
}

export type CrossDrop = {
  id: string
  seed: number
  /** search: the search missed a better build. rules: only the base's rules rate the new build lower. */
  kind: 'search' | 'rules'
  base: Build | null
  head: Build | null
  /** The base's build by the change's rules, and the change's build by the base's; null when not possible there. */
  baseByHead: Build | null
  headByBase: Build | null
}

/**
 * What got worse between two runs with different rules, comparing builds only
 * under one side's rules at a time. A seed is a search regression when the
 * change's own rules prefer the base's build; else it counts as a drop when
 * the base's rules rate the change's build lower than the base's.
 */
export function crossCompare(head: BenchRun, base: BenchRun, baseByHead: BenchRun, headByBase: BenchRun): CrossDrop[] {
  const seed = (run: BenchRun, id: string, n: number) => run.scenarios.find(s => s.id === id)?.seeds.find(s => s.seed === n)
  return head.scenarios.flatMap(s => s.seeds.flatMap((h): CrossDrop[] => {
    const b = seed(base, s.id, h.seed), bh = seed(baseByHead, s.id, h.seed), hb = seed(headByBase, s.id, h.seed)
    if (!b) return []
    if (!bh || !hb) throw new Error(`${s.id} seed ${h.seed}: not scored by both sides`)
    const kind = rankSeed(bh, h) > 0 ? 'search' : rankSeed(hb, b) < 0 ? 'rules' : null
    return kind ? [{ id: s.id, seed: h.seed, kind, base: b.best, head: h.best, baseByHead: bh.best, headByBase: hb.best }] : []
  }))
}

const middle = (values: number[]): number | null => {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

/** A scenario's score change in %: the median over its seeds. */
export const scenarioPct = (d: ScenarioDelta): number | null => middle(d.seeds.map(s => s.pct).filter((v): v is number => v != null))

export type Summary = {
  /** Scenarios with a % change (both runs have a build and the baseline's score is not 0). */
  compared: number
  median: number | null
  mean: number | null
  best: { id: string; pct: number } | null
  worst: { id: string; pct: number } | null
  /** Seeds that now meet every minimum, and seeds that no longer do. */
  gained: number
  lost: number
}

export function summarize(c: Comparison): Summary {
  const pcts = c.deltas.map(d => ({ id: d.id, pct: scenarioPct(d) })).filter((x): x is { id: string; pct: number } => x.pct != null)
  const sorted = [...pcts].sort((a, b) => a.pct - b.pct)
  const seeds = c.deltas.flatMap(d => d.seeds)
  return {
    compared: pcts.length,
    median: middle(pcts.map(x => x.pct)),
    mean: pcts.length ? pcts.reduce((n, x) => n + x.pct, 0) / pcts.length : null,
    best: sorted.at(-1) ?? null,
    worst: sorted[0] ?? null,
    gained: seeds.filter(s => s.validity === 'gained').length,
    lost: seeds.filter(s => s.validity === 'lost').length,
  }
}

/** The run fails when any scenario got worse or produced a build that does not verify. */
export function failed(c: Comparison): boolean {
  return c.counts.worse > 0 || c.counts.broken > 0 || c.mismatch != null
}

/** A baseline updated with this run's scenarios; with a partial run, the others are kept. */
export function mergeBaseline(current: BenchRun, baseline: BenchRun | null, partial: boolean): BenchRun {
  if (!partial || !baseline || baseline.pin.commit !== current.pin.commit || baseline.generations !== current.generations) return current
  const ran = new Set(current.scenarios.map(s => s.id))
  return { ...current, scenarios: [...baseline.scenarios.filter(s => !ran.has(s.id)), ...current.scenarios] }
}

/** Luck alone ranks an unchanged engine this low in 1 of 100 orders (one-sided normal quantile). */
const LUCK = -2.33

/**
 * Whether a scenario's drop still holds with more seeds: the current engine's
 * median is not higher, and its seeds rank lower than luck explains (rank-sum
 * test with ties, over rankSeed's order). The median alone called about one
 * order in four a drop when an engine ran against itself with other seeds.
 * A search that reaches the same best build less often holds too, even when
 * both medians are that build.
 */
export function dropHolds(current: readonly SeedResult[], baseline: readonly SeedResult[]): boolean {
  if (!current.length || !baseline.length || middleSign(current, baseline) > 0) return false
  const [n, m] = [current.length, baseline.length]
  let wins = 0
  for (const c of current) for (const b of baseline) wins += (rankSeed(c, b) + 1) / 2
  const all = [...current, ...baseline].sort(rankSeed)
  let ties = 0
  for (let i = 0, j = 0; i < all.length; i = j) {
    while (j < all.length && rankSeed(all[i], all[j]) === 0) j++
    ties += (j - i) ** 3 - (j - i)
  }
  const total = n + m
  const deviation = Math.sqrt(n * m / 12 * (total + 1 - ties / (total * (total - 1))))
  return deviation > 0 && (wins - n * m / 2) / deviation < LUCK
}

/**
 * Compares the medians of two engines. Each one's middle (the median seed, the
 * two middle seeds of an even count) is summed as (builds meeting every
 * minimum, minimums met, score).
 */
function middleSign(current: readonly SeedResult[], baseline: readonly SeedResult[]): number {
  const middle = (seeds: readonly SeedResult[]) => {
    const sorted = [...seeds].sort((a, b) => rankSeed(b, a))
    const mid = sorted.length % 2 ? [sorted[(sorted.length - 1) / 2]] : sorted.slice(sorted.length / 2 - 1, sorted.length / 2 + 1)
    return mid.reduce((sum, r) => [sum[0] + (r.best?.valid ? 1 : 0), sum[1] + (r.best?.met ?? -1), sum[2] + (r.best?.score ?? -1e12)], [0, 0, 0])
  }
  const [c, b] = [middle(current), middle(baseline)]
  for (let i = 0; i < c.length; i++) {
    const d = c[i] - b[i]
    if (Math.abs(d) > EPSILON) return Math.sign(d)
  }
  return 0
}
