// Forge bench: runs every scenario through the Rust engine the Forge ships
// and compares the results with the committed baseline. See README.md.
//
//   pnpm bench:forge                       quick tier (CI), compare
//   pnpm bench:forge:full                  every scenario, 3 seeds
//   pnpm bench:forge -- --only pvp-meta    one group, ids or id prefixes
//   pnpm bench:forge -- --update           accept the results as the new baseline
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { BENCH_DIR, loadCatalog } from './catalog.ts'
import { HAMMER_EVERY, HAMMER_MS, TEMPER_MS, WORKERS, prepareScenario } from './prepare.ts'
import { SCENARIOS, scenariosFor } from './scenarios.ts'
import { toScenarioResult, toSeedResult, type BenchRun, type RawRun } from './results.ts'
import { compareRuns, failed, mergeBaseline } from './compare.ts'
import { renderReport } from './report.ts'
import type { Tier } from './scenario.ts'

/** Per tier: the seeds each scenario runs and the generations recorded (the last is the budget). */
const TIERS: Record<Tier, { seeds: number[]; checkpoints: number[] }> = {
  quick: { seeds: [1], checkpoints: [10, 50, 150] },
  full: { seeds: [1, 2, 3], checkpoints: [10, 50, 150, 300] },
}
/**
 * Simulated milliseconds per clock read while tempering: about 5 reads per
 * millisecond, what the WASM build manages in a browser (the native build
 * reads 8 to 12 times), so tempering does about as much work as on the site.
 */
const CLOCK_STEP = 0.2

const ROOT = resolve(BENCH_DIR, '../..')
const WORK = join(BENCH_DIR, '.work')
const RUST = join(ROOT, 'rust-optimizer')

function buildRunner(): string {
  console.error('[bench] building the Rust runner (release)…')
  const out = execFileSync('cargo', ['test', '--release', '--locked', '--test', 'forge_bench', '--no-run', '--message-format=json'], { cwd: RUST, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] })
  for (const line of out.split('\n')) {
    if (!line.startsWith('{')) continue
    const msg = JSON.parse(line) as { reason?: string; target?: { name?: string }; executable?: string | null }
    if (msg.reason === 'compiler-artifact' && msg.target?.name === 'forge_bench' && msg.executable) return msg.executable
  }
  throw new Error('cargo did not report the forge_bench test binary')
}

/** The committed baseline, or null before the first `--update`. */
function readBaseline(path: string): BenchRun | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as BenchRun
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

function gitHead(): string {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() } catch { return 'unknown' }
}

function main() {
  const { values } = parseArgs({
    options: {
      tier: { type: 'string', default: 'quick' },
      only: { type: 'string', multiple: true },
      update: { type: 'boolean', default: false },
      list: { type: 'boolean', default: false },
    },
  })
  const tier = values.tier as Tier
  if (!(tier in TIERS)) throw new Error(`--tier: quick or full, not ${values.tier}`)
  const only = values.only?.flatMap(o => o.split(',')).filter(Boolean)
  const scenarios = scenariosFor(tier, only)
  if (!scenarios.length) throw new Error(`no ${tier} scenario matches ${only?.join(', ')}`)
  if (values.list) {
    for (const s of scenarios) console.log(`${s.id.padEnd(28)} ${s.group.padEnd(12)} ${s.tier.padEnd(6)} ${s.title}`)
    return
  }
  const partial = Boolean(only?.length)
  const { seeds, checkpoints } = TIERS[tier]

  mkdirSync(WORK, { recursive: true })
  const runner = buildRunner()
  const catalog = loadCatalog()
  const names = new Map(catalog.equipment.map(i => [i.ankama_id, i.name]))
  const run: BenchRun = { tier, pin: catalog.pin, generations: checkpoints[checkpoints.length - 1], date: new Date().toISOString(), engine: gitHead(), scenarios: [] }

  const input = join(WORK, 'input.json')
  const output = join(WORK, 'output.jsonl')
  const started = Date.now()
  for (const [i, s] of scenarios.entries()) {
    console.error(`[bench] ${i + 1}/${scenarios.length} ${s.id} — ${s.title}`)
    const p = prepareScenario(s, catalog)
    writeFileSync(input, JSON.stringify({
      id: s.id, seeds, workers: WORKERS, checkpoints, hammerEvery: HAMMER_EVERY, hammerMs: HAMMER_MS, temperMs: TEMPER_MS, clockStep: CLOCK_STEP,
      watch: p.watch, config: p.config, items: p.items, sets: p.sets, base: p.base, reference: s.reference?.equipped ?? null,
    }))
    rmSync(output, { force: true })
    const res = spawnSync(runner, ['--ignored', '--exact', 'run_order', '--nocapture'], { env: { ...process.env, BENCH_INPUT: input, BENCH_OUTPUT: output }, stdio: ['ignore', 'ignore', 'inherit'] })
    if (res.status !== 0) throw new Error(`${s.id}: the runner exited with ${res.status ?? res.signal}`)
    const raws = readFileSync(output, 'utf8').trim().split('\n').map(l => JSON.parse(l) as RawRun)
    run.scenarios.push(toScenarioResult(s, raws.map(r => toSeedResult(r, names, p.variants))))
  }
  console.error(`[bench] ${scenarios.length} scenarios in ${((Date.now() - started) / 60000).toFixed(1)} min`)

  const baselinePath = join(BENCH_DIR, 'baselines', `${tier}.json`)
  const baseline = readBaseline(baselinePath)
  const comparison = compareRuns(run, baseline, { partial })
  const report = renderReport(run, comparison)
  writeFileSync(join(WORK, `${tier}-latest.json`), JSON.stringify(run, null, 1))
  writeFileSync(join(WORK, `${tier}-report.md`), report)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report)
  console.log(report)

  if (values.update) {
    const merged = mergeBaseline(run, baseline, partial)
    const order = new Map(SCENARIOS.map((s, i) => [s.id, i]))
    merged.scenarios.sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9))
    mkdirSync(join(BENCH_DIR, 'baselines'), { recursive: true })
    writeFileSync(baselinePath, JSON.stringify(merged, null, 1) + '\n')
    console.error(`[bench] baseline written: ${baselinePath}`)
    return
  }
  if (failed(comparison)) {
    console.error('[bench] quality regressed (or the baseline does not match): see the report above')
    process.exitCode = 1
  }
}

main()
