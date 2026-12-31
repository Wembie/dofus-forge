// Scores a found build with this checkout's rules: its TypeScript prepares
// the order, the given runner's engine rates the build. rescore.ts and
// cross.ts use it to compare builds two versions of the site found.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BENCH_DIR, type Catalog } from './catalog.ts'
import { HAMMER_EVERY, HAMMER_MS, TEMPER_MS, WORKERS, prepareScenario, type Prepared } from './prepare.ts'
import { dracoruneLabel, type Build } from './results.ts'
import type { Scenario } from './scenario.ts'

const WORK = join(BENCH_DIR, '.work')

export type Scored = {
  /** Null when the build is not possible under these rules. */
  build: Build | null
  conditionsOk: boolean | null
  /** Why it is not possible. */
  unreachable: string[]
}

/** The build's slots as the prepared order names them, and the converted pieces it does not offer. */
export function wearPrepared(build: Build, variants: Prepared['variants']): { equipped: Record<string, number>; missing: string[] } {
  const equipped: Record<string, number> = {}
  const missing: string[] = []
  for (const it of build.items) {
    const variant = it.dracorune && Object.entries(variants).find(([, v]) => v.realId === it.id && dracoruneLabel(v.rune) === it.dracorune && v.fixed === it.fixed)
    if (it.dracorune && !variant) missing.push(`${it.name} [${it.dracorune}]`)
    equipped[it.slot] = variant ? Number(variant[0]) : it.id
  }
  return { equipped, missing }
}

/** A scenario's scorer; the order is prepared once for all its builds. */
export function scorer(scenario: Scenario, catalog: Catalog, runner: string): (build: Build) => Scored {
  mkdirSync(WORK, { recursive: true })
  const input = join(WORK, 'rescore-input.json')
  const p = prepareScenario(scenario, catalog)
  writeFileSync(input, JSON.stringify({
    id: scenario.id, seeds: [1], workers: WORKERS, checkpoints: [1], hammerEvery: HAMMER_EVERY, hammerMs: HAMMER_MS, temperMs: TEMPER_MS, clockStep: 0.2,
    watch: p.watch, config: p.config, items: p.items, sets: p.sets, base: p.base, reference: null,
  }))
  return build => {
    const { equipped, missing } = wearPrepared(build, p.variants)
    if (missing.length) return { build: null, conditionsOk: null, unreachable: missing }
    const res = spawnSync(runner, ['--ignored', '--exact', 'rescore_build', '--nocapture', '--quiet'], { env: { ...process.env, BENCH_INPUT: input, BENCH_EQUIPPED: JSON.stringify(equipped) }, encoding: 'utf8' })
    const line = res.stdout?.split('\n').find(l => l.startsWith('{'))
    if (res.status !== 0 || !line) throw new Error(`${scenario.id}: rescore failed (${res.status ?? res.error?.message})\n${res.stderr}`)
    const r = JSON.parse(line) as { result: { score: number; meetsRequired: boolean; requirementsMet: number; requirementsTotal: number; stats: Record<string, number> } | null; conditionsOk: boolean | null; unreachable: string[] }
    return {
      build: r.result && { ...build, score: r.result.score, valid: r.result.meetsRequired, met: r.result.requirementsMet, total: r.result.requirementsTotal, stats: r.result.stats },
      conditionsOk: r.conditionsOk,
      unreachable: r.unreachable,
    }
  }
}
