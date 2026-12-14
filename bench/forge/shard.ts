// Splits a bench run into shards that run on separate machines and joins
// their results back. A unit is one scenario and one seed: the runner is
// deterministic per unit, so a shard gives the very results the same units
// give in a whole run, and joining every shard gives the whole run.
import type { BenchRun, ScenarioResult } from './results.ts'

export type Unit = { id: string; seed: number }

export function units(ids: readonly string[], seeds: readonly number[]): Unit[] {
  return ids.flatMap(id => seeds.map(seed => ({ id, seed })))
}

/** `i/N`, 1-based: "3/20". */
export function parseShard(spec: string): { index: number; count: number } {
  const m = /^(\d+)\/(\d+)$/.exec(spec)
  const index = Number(m?.[1]), count = Number(m?.[2])
  if (!m || count < 1 || index < 1 || index > count) throw new Error(`--shard: expected i/N with 1 <= i <= N, not ${spec}`)
  return { index, count }
}

/**
 * The units of shard `index` of `count`. Seeds of one scenario go to
 * different shards (round robin over scenario × seed), so slow scenarios
 * spread out instead of piling on one machine.
 */
export function shardUnits(all: readonly Unit[], index: number, count: number): Unit[] {
  return all.filter((_, i) => i % count === index - 1)
}

/** How many shards give each about `perShard` units, at most `max`. */
export function shardCount(unitCount: number, perShard: number, max: number): number {
  return Math.max(1, Math.min(max, Math.ceil(unitCount / perShard)))
}

/** The seeds each scenario of a shard runs, in scenario order. */
export function seedsByScenario(selected: readonly Unit[]): Map<string, number[]> {
  const out = new Map<string, number[]>()
  for (const u of selected) out.set(u.id, [...(out.get(u.id) ?? []), u.seed])
  return out
}

/**
 * Joins shard runs into one run. Every shard must have run the same tier,
 * data and budget; a unit present twice is an error (overlapping shards).
 */
export function mergeRuns(runs: readonly BenchRun[], order: readonly string[]): BenchRun {
  if (!runs.length) throw new Error('--merge: no shard results')
  const [first] = runs
  for (const r of runs) {
    if (r.tier !== first.tier || r.generations !== first.generations || r.pin.commit !== first.pin.commit || r.engine !== first.engine) {
      throw new Error(`--merge: shards differ (tier ${r.tier}/${first.tier}, generations ${r.generations}/${first.generations}, data ${r.pin.commit.slice(0, 8)}/${first.pin.commit.slice(0, 8)}, engine ${r.engine.slice(0, 8)}/${first.engine.slice(0, 8)})`)
    }
  }
  const byId = new Map<string, ScenarioResult>()
  for (const r of runs) {
    for (const s of r.scenarios) {
      const have = byId.get(s.id)
      if (!have) {
        byId.set(s.id, { ...s, seeds: [...s.seeds] })
        continue
      }
      for (const seed of s.seeds) {
        if (have.seeds.some(x => x.seed === seed.seed)) throw new Error(`--merge: ${s.id} seed ${seed.seed} is in two shards`)
        have.seeds.push(seed)
      }
    }
  }
  const rank = new Map(order.map((id, i) => [id, i]))
  const scenarios = [...byId.values()]
    .map(s => ({ ...s, seeds: s.seeds.sort((a, b) => a.seed - b.seed) }))
    .sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9))
  const date = runs.map(r => r.date).sort().at(-1) ?? first.date
  return { ...first, date, scenarios }
}
