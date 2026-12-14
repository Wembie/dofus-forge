// Tells a search regression from a rule change. For each scenario that got
// worse in the last run, scores the baseline's best build with the current
// engine: if the old build is still worth more than what the search found
// now, the search regressed; if it is worth less (an item or set cap now
// applies, a minimum now binds, a condition now fails), the drop comes from
// the corrected rules.
//
//   pnpm bench:forge                        (writes .work/<tier>-latest.json)
//   tsx --tsconfig tsconfig.bench.json bench/forge/rescore.ts [--tier quick] [--only id ...]
//
// In the cloud A/B: --latest <run.json> --baseline <base run.json> compare
// two saved runs, --runner reuses a built runner, --md writes the verdicts
// as Markdown, --ids writes the scenarios with a search regression as a
// JSON list (the workflow reruns them with more seeds: confirm.ts). Exit
// code 1 on a search regression.
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { BENCH_DIR, loadCatalog } from './catalog.ts'
import { HAMMER_EVERY, HAMMER_MS, TEMPER_MS, WORKERS, prepareScenario } from './prepare.ts'
import { SCENARIOS } from './scenarios.ts'
import { dracoruneLabel, type BenchRun, type Build } from './results.ts'

const WORK = join(BENCH_DIR, '.work')
const RUST = resolve(BENCH_DIR, '../../rust-optimizer')

function runner(): string {
  const out = execFileSync('cargo', ['test', '--release', '--locked', '--test', 'forge_bench', '--no-run', '--message-format=json'], { cwd: RUST, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'inherit'] })
  const exe = out.split('\n').filter(Boolean).map(l => JSON.parse(l)).find(m => m.reason === 'compiler-artifact' && m.target?.name === 'forge_bench' && m.executable)?.executable
  if (!exe) throw new Error('forge_bench runner not built')
  return exe
}

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const ordered = (b: Build) => [b.valid ? 1 : 0, b.met, b.score]
const cmp = (a: Build, b: Build) => { const x = ordered(a), y = ordered(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0 }

function main() {
  const { values } = parseArgs({
    options: {
      tier: { type: 'string', default: 'quick' },
      only: { type: 'string', multiple: true },
      latest: { type: 'string' },
      baseline: { type: 'string' },
      runner: { type: 'string' },
      md: { type: 'string' },
      ids: { type: 'string' },
    },
  })
  const tier = values.tier as 'quick' | 'full'
  const latest = JSON.parse(readFileSync(values.latest ?? join(WORK, `${tier}-latest.json`), 'utf8')) as BenchRun
  const baseline = JSON.parse(readFileSync(values.baseline ?? join(BENCH_DIR, 'baselines', `${latest.tier}.json`), 'utf8')) as BenchRun
  const only = values.only?.flatMap(o => o.split(','))
  const exe = values.runner ? resolve(values.runner) : runner()
  const md: string[] = []
  let drops = 0
  const catalog = loadCatalog()
  const input = join(WORK, 'rescore-input.json')
  let regressions = 0
  const regressed = new Set<string>()

  for (const now of latest.scenarios) {
    if (only?.length && !only.includes(now.id)) continue
    const before = baseline.scenarios.find(s => s.id === now.id)
    const scenario = SCENARIOS.find(s => s.id === now.id)
    if (!before || !scenario) continue
    const p = prepareScenario(scenario, catalog)
    writeFileSync(input, JSON.stringify({
      id: scenario.id, seeds: [1], workers: WORKERS, checkpoints: [1], hammerEvery: HAMMER_EVERY, hammerMs: HAMMER_MS, temperMs: TEMPER_MS, clockStep: 0.2,
      watch: p.watch, config: p.config, items: p.items, sets: p.sets, base: p.base, reference: null,
    }))
    for (const seed of now.seeds) {
      const old = before.seeds.find(s => s.seed === seed.seed)?.best
      const found = seed.best
      if (!old || !found || cmp(found, old) >= 0) continue
      // Back to the prepared ids: a converted item is the variant of that item with that conversion.
      const equipped: Record<string, number> = {}
      for (const it of old.items) {
        const variant = it.dracorune && Object.entries(p.variants).find(([, v]) => v.realId === it.id && dracoruneLabel(v.rune) === it.dracorune)
        equipped[it.slot] = variant ? Number(variant[0]) : it.id
      }
      const res = spawnSync(exe, ['--ignored', '--exact', 'rescore_build', '--nocapture', '--quiet'], { env: { ...process.env, BENCH_INPUT: input, BENCH_EQUIPPED: JSON.stringify(equipped) }, encoding: 'utf8' })
      const line = res.stdout.split('\n').find(l => l.startsWith('{'))
      if (res.status !== 0 || !line) throw new Error(`${now.id}: rescore failed (${res.status})\n${res.stderr}`)
      const r = JSON.parse(line) as { result: { score: number; meetsRequired: boolean; requirementsMet: number; stats: Record<string, number> } | null; conditionsOk: boolean | null; unreachable: string[]; conditionErrors: string[] }
      const rescored = r.result && { score: r.result.score, valid: r.result.meetsRequired, met: r.result.requirementsMet } as Build
      const verdict = !rescored ? 'old build illegal now' : cmp(rescored, found) > 0 ? 'SEARCH REGRESSION' : 'rule change'
      if (verdict === 'SEARCH REGRESSION') {
        regressions++
        regressed.add(now.id)
      }
      drops++
      md.push(`| \`${now.id}\` | ${seed.seed} | ${num(old.score)} (${old.met}/${old.total}${old.valid ? ' ✓' : ''}) | ${num(found.score)} (${found.met}/${found.total}${found.valid ? ' ✓' : ''}) | ${rescored ? `${num(rescored.score)} (${rescored.met}${rescored.valid ? ' ✓' : ''})` : 'illegal'}${r.conditionsOk === false ? ', condition fails' : ''} | ${verdict === 'SEARCH REGRESSION' ? '🔴 search regression' : verdict === 'rule change' ? '⚪ rule change' : '⚪ old build illegal now'} |`)
      console.log(`${now.id} seed ${seed.seed}: baseline ${old.score} (valid ${old.valid}, ${old.met}/${old.total}) → now ${found.score} (valid ${found.valid}, ${found.met}/${found.total}); old build under current rules: ${rescored ? `${rescored.score} (valid ${rescored.valid}, ${rescored.met})` : 'illegal'}${r.conditionsOk === false ? ', a worn item\'s condition fails' : ''} → ${verdict}`)
      if (r.result) {
        const diff = Object.entries(r.result.stats).filter(([k, v]) => old.stats[k] !== undefined && old.stats[k] !== v).map(([k, v]) => `${k} ${old.stats[k]}→${v}`)
        if (diff.length) console.log(`  stats that changed under the current rules: ${diff.join(', ')}`)
      }
      if (r.unreachable.length) console.log(`  not in the current pools: ${r.unreachable.join('; ')}`)
    }
  }
  const summary = drops
    ? ['', '## Drops rescored', '', 'Each seed that got worse: the old best build scored with the new engine\'s rules. A rule change (the old build breaks a corrected rule or is now worth less) is accepted; a search regression (the old build is still legal and worth more) is not.', '', '| Scenario | Seed | Before | After | Old build, new rules | Verdict |', '|---|---|---|---|---|---|', ...md, '']
    : ['', '## Drops rescored', '', 'No seed got worse.', '']
  if (values.md) writeFileSync(values.md, summary.join('\n'))
  if (values.ids) writeFileSync(values.ids, JSON.stringify([...regressed]))
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join('\n'))
  if (regressions) {
    console.error(`[rescore] ${regressions} search regression(s)`)
    process.exitCode = 1
  }
}

main()
