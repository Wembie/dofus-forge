// Compares two runs whose orders were built by different TypeScript (a
// change to forgeConfig.ts, dracoCatalog.ts…). Their scores cannot be
// compared directly: each side may count another weight, minimum or item. So
// every build that changed is scored by both sides, and builds are only
// compared under the same rules:
//
//   cross.ts --score base.json --unless head.json --runner <head runner> --out base-by-head.json
//            in this change's checkout: the base's builds by this change's rules
//   cross.ts --score head.json --unless base.json --runner <base runner> --out head-by-base.json
//            in the base's checkout (base-tree.sh): the other way round
//   cross.ts --head head.json --base base.json --base-by-head … --head-by-base … --md cross.md --ids regressed.json --lost lost.json
//
// --unless skips the seeds where both runs hold the same build and score.
// --ids gets the orders with a search regression, for confirm.ts, and --lost
// the orders whose new builds the base's rules rate lower. Exit code 1 on a
// search regression.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { loadCatalog } from './catalog.ts'
import { crossCompare, sameBuild } from './compare.ts'
import type { BenchRun, Build, SeedResult } from './results.ts'
import { SCENARIOS } from './scenarios.ts'
import { scorer } from './score.ts'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as BenchRun
const seedOf = (run: BenchRun | null, id: string, seed: number): SeedResult | undefined => run?.scenarios.find(s => s.id === id)?.seeds.find(s => s.seed === seed)

function score(run: BenchRun, unless: BenchRun | null, runner: string): BenchRun {
  const catalog = loadCatalog()
  return {
    ...run,
    scenarios: run.scenarios.map(result => {
      const scenario = SCENARIOS.find(s => s.id === result.id)
      const pending = result.seeds.filter(s => s.best && !sameBuild(s, seedOf(unless, result.id, s.seed)))
      if (!scenario || !pending.length) return result
      console.error(`[cross] ${result.id}: ${pending.length} build(s)`)
      const rate = scorer(scenario, catalog, runner)
      return {
        ...result,
        seeds: result.seeds.map(s => {
          if (!pending.includes(s)) return s
          // A build with a piece these rules leave out of the search is not possible under them.
          const rated = rate(s.best!)
          const build = rated.unreachable.length ? null : rated.build
          return { ...s, best: build, validScore: build?.valid ? build.score : null }
        }),
      }
    }),
  }
}

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const cell = (b: Build | null) => b ? `${num(b.score)} (${b.met}/${b.total}${b.valid ? ' ✓' : ''})` : 'not possible'

function main() {
  const { values } = parseArgs({
    options: {
      score: { type: 'string' }, unless: { type: 'string' }, runner: { type: 'string' }, out: { type: 'string' },
      head: { type: 'string' }, base: { type: 'string' }, 'base-by-head': { type: 'string' }, 'head-by-base': { type: 'string' },
      md: { type: 'string' }, ids: { type: 'string' }, lost: { type: 'string' },
    },
  })
  if (values.score) {
    if (!values.runner || !values.out) throw new Error('--score needs --runner and --out')
    writeFileSync(values.out, JSON.stringify(score(read(values.score), values.unless ? read(values.unless) : null, resolve(values.runner)), null, 1))
    return
  }
  if (!values.head || !values.base || !values['base-by-head'] || !values['head-by-base']) throw new Error('--head, --base, --base-by-head and --head-by-base are required')
  const drops = crossCompare(read(values.head), read(values.base), read(values['base-by-head']), read(values['head-by-base']))
  const ids = (kind: 'search' | 'rules') => [...new Set(drops.filter(d => d.kind === kind).map(d => d.id))]
  const regressed = ids('search')
  const lost = ids('rules')
  const md = ['', '## Builds compared under the same rules', '', "This change edits the TypeScript that builds the orders, so each side ran with its own and the scores above may not be on one scale. Here both builds of a seed are scored by one side's rules at a time. A **search regression** (the base's build is worth more by this change's own rules) fails the run if it holds with more seeds. A build **worth less by the base's rules** is what the edit costs: check that it is meant.", '',
    ...(drops.length
      ? ['| Scenario | Seed | By the base\'s rules: before → after | By this change\'s rules: before → after | Verdict |', '|---|---|---|---|---|',
        ...drops.map(d => `| \`${d.id}\` | ${d.seed} | ${cell(d.base)} → ${cell(d.headByBase)} | ${cell(d.baseByHead)} → ${cell(d.head)} | ${d.kind === 'search' ? '🔴 search regression' : "🟠 worth less by the base's rules"} |`)]
      : ['No seed got worse by either side\'s rules.']), '']
  if (values.md) writeFileSync(values.md, md.join('\n'))
  if (values.ids) writeFileSync(values.ids, JSON.stringify(regressed))
  if (values.lost) writeFileSync(values.lost, JSON.stringify(lost))
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n'))
  console.log(md.join('\n'))
  if (regressed.length) {
    console.error(`[cross] ${regressed.length} order(s) with a search regression`)
    process.exitCode = 1
  }
}

main()
