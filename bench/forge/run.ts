// Forge bench: runs every scenario through the Rust engine the Forge ships
// and compares the results with the committed baseline. See README.md.
//
//   pnpm bench:forge                       quick tier (CI), compare
//   pnpm bench:forge:full                  every scenario, 3 seeds
//   pnpm bench:forge -- --only pvp-meta    one group, ids or id prefixes
//   pnpm bench:forge -- --update           accept the results as the new baseline
//   pnpm bench:forge -- --fresh            ignore the progress a stopped run left
//   pnpm bench:forge -- --jobs 6           run 6 scenario seeds at once
//
// Sharded, as the cloud workflow does (.github/workflows/forge-bench.yml):
//
//   run.ts --tier full --plan                          the shard list, as JSON
//   run.ts --tier full --shard 3/20 --out a.json       one shard's results, not compared
//          [--weights run.json]                        split by the times of that run
//   run.ts --merge a.json b.json … --out run.json      join shards into one run
//   run.ts --merge … [--against base.json]             join and compare, with the baseline or another run
//   run.ts --tier full --only <id> --seeds 4,5,6       other seeds than the tier's (confirm.ts)
//
// Every finished scenario seed is saved to a progress file: a run that stops
// (Ctrl+C, the PC turned off) resumes where it left off when started again,
// as long as the engine, the bench and the game data are unchanged.
//
// Exit code: 1 when a build fails verification or the runs cannot be
// compared, 2 when the only problem is a scenario that got worse (then
// rescore.ts tells a search regression from a rule change).
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { BENCH_DIR, loadCatalog, readPin, type Catalog } from './catalog.ts'
import { EARLY_POLISH, EARLY_POLISH_MS, HAMMER_EVERY, HAMMER_MS, TEMPER_MS, WORKERS, prepareScenario } from './prepare.ts'
import { SCENARIOS, scenariosFor } from './scenarios.ts'
import { toScenarioResult, toSeedResult, type BenchRun, type RawRun, type ScenarioResult } from './results.ts'
import { compareRuns, failed, mergeBaseline } from './compare.ts'
import { renderReport } from './report.ts'
import { mergeRuns, parseShard, seedsByScenario, shardCount, shardUnits, unitWeights, units, type Unit } from './shard.ts'
import type { Scenario, Tier } from './scenario.ts'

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

/** A saved run (the committed baseline, a shard), or null when the file does not exist. */
function readRun(path: string): BenchRun | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as BenchRun
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw e
  }
}

/** What a saved result depends on: a change to any of it starts the run over. */
const ENGINE_PATHS = ['rust-optimizer/src', 'rust-optimizer/tests/forge_bench.rs', 'rust-optimizer/Cargo.lock']
/** The bench's side of a result: how orders are built and read back. */
const BENCH_PATHS = ['bench/forge', 'src/features/optimizer', 'src/engine', 'tsconfig.bench.json']

/** Bench files that run, compare or report but never change a result. */
const ORCHESTRATION = /[\\/]bench[\\/]forge[\\/](run|shard|compare|report|rescore|confirm)\.ts$|\.test\.ts$/

function fingerprint(settings: unknown, paths = [...ENGINE_PATHS, ...BENCH_PATHS]): string {
  const hash = createHash('sha256').update(JSON.stringify(settings))
  for (const path of paths) {
    const abs = join(ROOT, path)
    const files = statSync(abs).isDirectory()
      ? readdirSync(abs, { recursive: true, withFileTypes: true }).filter(d => d.isFile()).map(d => join(d.parentPath, d.name))
      : [abs]
    for (const file of files.filter(f => !/[\\/](\.work|baselines|__tests__)[\\/]/.test(f) && !f.endsWith('.md') && !ORCHESTRATION.test(f)).sort()) {
      hash.update(relative(ROOT, file).split(sep).join('/')).update(readFileSync(file))
    }
  }
  return hash.digest('hex')
}

/** Adds a result's seeds to the scenario's (a scenario's seeds can finish apart). */
function addResult(results: Map<string, ScenarioResult>, r: ScenarioResult) {
  const have = results.get(r.id)
  if (!have) results.set(r.id, { ...r, seeds: [...r.seeds] })
  else for (const seed of r.seeds) if (!have.seeds.some(x => x.seed === seed.seed)) have.seeds.push(seed)
}

/** Scenario seeds a stopped run already finished with this same engine and data. */
function readProgress(path: string, key: string): Map<string, ScenarioResult> {
  const done = new Map<string, ScenarioResult>()
  if (!existsSync(path)) return done
  const [head, ...lines] = readFileSync(path, 'utf8').split('\n').filter(Boolean)
  if ((JSON.parse(head) as { key?: string }).key !== key) {
    const stale = `${path}.stale-${Date.now()}`
    renameSync(path, stale)
    console.error(`[bench] the engine, bench or data changed since the saved progress: starting over (old progress kept in ${basename(stale)})`)
    return done
  }
  for (const line of lines) {
    try {
      addResult(done, JSON.parse(line) as ScenarioResult)
    } catch { /* a line cut by a stop mid-write: that scenario runs again */ }
  }
  return done
}

function gitHead(): string {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim() } catch { return 'unknown' }
}

/** One runner call: a scenario and the seeds it runs. */
type Task = { scenario: Scenario; seeds: number[]; checkpoints: number[] }

function runTask(runner: string, task: Task, catalog: Catalog, names: Map<number, string>, files: string): Promise<ScenarioResult> {
  const { scenario: s, seeds, checkpoints } = task
  const p = prepareScenario(s, catalog)
  const input = `${files}-input.json`
  const output = `${files}-output.jsonl`
  writeFileSync(input, JSON.stringify({
    id: s.id, seeds, workers: WORKERS, checkpoints, hammerEvery: HAMMER_EVERY, hammerMs: HAMMER_MS, earlyPolish: EARLY_POLISH, earlyPolishMs: EARLY_POLISH_MS, temperMs: TEMPER_MS, clockStep: CLOCK_STEP,
    watch: p.watch, config: p.config, items: p.items, sets: p.sets, base: p.base, reference: s.reference?.equipped ?? null,
  }))
  rmSync(output, { force: true })
  return new Promise((done, fail) => {
    const child = spawn(runner, ['--ignored', '--exact', 'run_order', '--nocapture'], { env: { ...process.env, BENCH_INPUT: input, BENCH_OUTPUT: output }, stdio: ['ignore', 'ignore', 'inherit'] })
    child.on('error', fail)
    child.on('close', (code, signal) => {
      if (code !== 0) return fail(new Error(`${s.id}: the runner exited with ${code ?? signal}`))
      try {
        const raws = readFileSync(output, 'utf8').trim().split('\n').map(l => JSON.parse(l) as RawRun)
        done(toScenarioResult(s, raws.map(r => toSeedResult(r, names, p.variants))))
      } catch (e) {
        fail(e)
      }
    })
  })
}

/** Runs the tasks `jobs` at a time; `slot` tells concurrent tasks apart. */
async function pool<T>(tasks: readonly T[], jobs: number, work: (task: T, slot: number) => Promise<void>) {
  let next = 0
  await Promise.all(Array.from({ length: Math.min(jobs, tasks.length) }, async (_, slot) => {
    while (next < tasks.length) await work(tasks[next++], slot)
  }))
}

const positive = (name: string, value: string | undefined): number => {
  const n = Number(value)
  if (!Number.isInteger(n) || n < 1) throw new Error(`--${name}: expected a positive integer, not ${value}`)
  return n
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      tier: { type: 'string', default: 'quick' },
      only: { type: 'string', multiple: true },
      update: { type: 'boolean', default: false },
      list: { type: 'boolean', default: false },
      fresh: { type: 'boolean', default: false },
      jobs: { type: 'string', default: '1' },
      plan: { type: 'boolean', default: false },
      'per-shard': { type: 'string', default: '12' },
      'max-shards': { type: 'string', default: '20' },
      shard: { type: 'string' },
      out: { type: 'string' },
      merge: { type: 'boolean', default: false },
      against: { type: 'string' },
      report: { type: 'string' },
      runner: { type: 'string' },
      engine: { type: 'string' },
      weights: { type: 'string' },
      seeds: { type: 'string' },
    },
  })
  if (positionals.length && !values.merge) throw new Error(`unexpected arguments: ${positionals.join(' ')} (the shard files of --merge?)`)

  let run: BenchRun
  let partial: boolean
  if (values.merge) {
    const runs = positionals.map(f => {
      const r = readRun(resolve(f))
      if (!r) throw new Error(`--merge: ${f} does not exist`)
      return r
    })
    run = mergeRuns(runs, SCENARIOS.map(s => s.id))
    partial = false
    console.error(`[bench] merged ${runs.length} shard(s): ${run.scenarios.length} scenarios, ${run.scenarios.reduce((n, s) => n + s.seeds.length, 0)} seed runs`)
  } else {
    const tier = values.tier as Tier
    if (!(tier in TIERS)) throw new Error(`--tier: quick or full, not ${values.tier}`)
    const only = values.only?.flatMap(o => o.split(',')).filter(Boolean)
    const scenarios = scenariosFor(tier, only)
    if (!scenarios.length) throw new Error(`no ${tier} scenario matches ${only?.join(', ')}`)
    if (values.list) {
      for (const s of scenarios) console.log(`${s.id.padEnd(28)} ${s.group.padEnd(12)} ${s.tier.padEnd(6)} ${s.title}`)
      return
    }
    const { checkpoints } = TIERS[tier]
    const seeds = values.seeds ? values.seeds.split(',').map(s => positive('seeds', s)) : TIERS[tier].seeds
    const settings = { tier, seeds, checkpoints, pin: readPin(), WORKERS, HAMMER_EVERY, HAMMER_MS, EARLY_POLISH, EARLY_POLISH_MS, TEMPER_MS, CLOCK_STEP }
    let selected: Unit[] = units(scenarios.map(s => s.id), seeds)
    if (values.plan) {
      const count = shardCount(selected.length, positive('per-shard', values['per-shard']), positive('max-shards', values['max-shards']))
      // benchKey: everything but the engine that a result depends on. Two runs
      // of one engine with the same benchKey give the same builds, so the
      // workflow reuses the base engine's results from an earlier run.
      console.log(JSON.stringify({ units: selected.length, shard: Array.from({ length: count }, (_, i) => `${i + 1}/${count}`), benchKey: fingerprint(settings, BENCH_PATHS) }))
      return
    }
    if (values.shard) {
      const { index, count } = parseShard(values.shard)
      // Balanced by each unit's time in a saved run (--weights, the last cloud
      // run in CI; else the committed baseline): every shard job must read the
      // same file to get the same split.
      const weights = values.weights ? readRun(resolve(values.weights)) : readRun(join(BENCH_DIR, 'baselines', `${tier}.json`))
      if (values.weights && !weights) throw new Error(`--weights: ${values.weights} does not exist`)
      selected = shardUnits(selected, index, count, unitWeights(weights))
    }
    partial = Boolean(only?.length || values.shard)
    const jobs = positive('jobs', values.jobs)

    mkdirSync(WORK, { recursive: true })
    const runner = values.runner ? resolve(values.runner) : buildRunner()
    const catalog = loadCatalog()
    const names = new Map(catalog.equipment.map(i => [i.ankama_id, i.name]))
    run = { tier, pin: catalog.pin, generations: checkpoints[checkpoints.length - 1], date: new Date().toISOString(), engine: values.engine ?? gitHead(), scenarios: [] }

    // A run written to --out keeps its progress next to it: shards of one
    // machine do not share a progress file.
    const stem = values.out ? join(WORK, basename(values.out).replace(/\.json$/, '')) : join(WORK, tier)
    const progressPath = `${stem}-progress.jsonl`
    const key = fingerprint({
      ...settings,
      shard: values.shard, runner: values.runner && createHash('sha256').update(readFileSync(runner)).digest('hex'),
    })
    const results = values.fresh ? new Map<string, ScenarioResult>() : readProgress(progressPath, key)
    const isDone = (u: Unit) => results.get(u.id)?.seeds.some(s => s.seed === u.seed) ?? false
    const pending = selected.filter(u => !isDone(u))
    if (!results.size) writeFileSync(progressPath, JSON.stringify({ key, tier, started: new Date().toISOString() }) + '\n')
    else console.error(`[bench] resuming: ${selected.length - pending.length}/${selected.length} scenario seeds already done`)

    const byId = new Map(scenarios.map(s => [s.id, s]))
    // One call per scenario runs its seeds back to back; with --jobs each
    // seed is its own call, so seeds of one scenario run at once too.
    const tasks: Task[] = jobs > 1
      ? pending.map(u => ({ scenario: byId.get(u.id)!, seeds: [u.seed], checkpoints }))
      : [...seedsByScenario(pending)].map(([id, list]) => ({ scenario: byId.get(id)!, seeds: list, checkpoints }))
    const started = Date.now()
    let finished = 0
    await pool(tasks, jobs, async (task, slot) => {
      console.error(`[bench] ${task.scenario.id} seed ${task.seeds.join(', ')} — ${task.scenario.title}`)
      const result = await runTask(runner, task, catalog, names, `${stem}-${slot}`)
      addResult(results, result)
      appendFileSync(progressPath, JSON.stringify(result) + '\n')
      finished += task.seeds.length
      console.error(`[bench] ${selected.length - pending.length + finished}/${selected.length} scenario seeds done`)
    })
    console.error(`[bench] ${pending.length} scenario seeds in ${((Date.now() - started) / 60000).toFixed(1)} min`)

    const wanted = seedsByScenario(selected)
    run.scenarios = scenarios.filter(s => wanted.has(s.id)).map(s => {
      const r = results.get(s.id)!
      const keep = new Set(wanted.get(s.id))
      return { ...r, seeds: r.seeds.filter(x => keep.has(x.seed)).sort((a, b) => a.seed - b.seed) }
    })
    // Only a run that saw all its scenario seeds through clears its progress.
    if (!only?.length) rmSync(progressPath, { force: true })
  }

  if (values.out) {
    mkdirSync(dirname(resolve(values.out)), { recursive: true })
    writeFileSync(values.out, JSON.stringify(run, null, 1) + '\n')
    console.error(`[bench] results written: ${values.out}`)
    return
  }

  const baselinePath = join(BENCH_DIR, 'baselines', `${run.tier}.json`)
  const baseline = readRun(baselinePath)
  const against = values.against ? readRun(resolve(values.against)) : baseline
  if (values.against && !against) throw new Error(`--against: ${values.against} does not exist`)
  const comparison = compareRuns(run, against, { partial })
  const report = renderReport(run, comparison, values.against ? `engine \`${against!.engine.slice(0, 8)}\` (${basename(values.against)})` : 'the committed baseline')
  const reportPath = values.report ?? join(WORK, `${run.tier}-report.md`)
  mkdirSync(dirname(resolve(reportPath)), { recursive: true })
  writeFileSync(values.report ? reportPath.replace(/\.md$/, '.json') : join(WORK, `${run.tier}-latest.json`), JSON.stringify(run, null, 1))
  writeFileSync(reportPath, report)
  if (process.env.GITHUB_STEP_SUMMARY && !values.report) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report)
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
    const only = comparison.counts.broken === 0 && comparison.mismatch == null
    console.error(only ? '[bench] a scenario got worse: run rescore.ts to tell a search regression from a rule change' : '[bench] a build failed verification or the runs cannot be compared: see the report above')
    process.exitCode = only ? 2 : 1
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
