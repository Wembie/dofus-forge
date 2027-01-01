// Confirms with more seeds the drops rescore.ts calls search regressions.
// The workflow reruns each such scenario with extra seeds on both engines;
// this joins those seeds with the A/B's and keeps a drop only when all of
// them together rank lower than luck explains (dropHolds): a few unlucky
// seeds are noise, a search that reaches the best builds less often is a
// regression.
//
//   tsx --tsconfig tsconfig.bench.json bench/forge/confirm.ts \
//     --head full-latest.json --base base.json --ids regressed.json [--md confirm.md] \
//     extra/head-<id>.json extra/base-<id>.json …
//
// Each extra file is one engine's run of one scenario: its name starts with
// head- or base-. Exit code 1 when a drop holds.
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'
import { parseArgs } from 'node:util'
import { dropHolds } from './compare.ts'
import type { BenchRun, SeedResult } from './results.ts'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as BenchRun
const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const scores = (seeds: SeedResult[]) => [...seeds].sort((a, b) => a.seed - b.seed).map(s => s.best ? `${num(s.best.score)}${s.best.valid ? '' : '✗'}` : '—').join(' / ')

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      head: { type: 'string' },
      base: { type: 'string' },
      ids: { type: 'string' },
      md: { type: 'string' },
    },
  })
  if (!values.head || !values.base || !values.ids) throw new Error('--head, --base and --ids are required')
  const runs = { head: read(values.head), base: read(values.base) }
  const ids = JSON.parse(readFileSync(values.ids, 'utf8')) as string[]
  const extra = positionals.map(f => ({ side: basename(f).startsWith('base-') ? 'base' as const : 'head' as const, run: read(f) }))
  const seedsOf = (side: 'head' | 'base', id: string): SeedResult[] => {
    const all = [runs[side], ...extra.filter(e => e.side === side).map(e => e.run)].flatMap(r => r.scenarios.filter(s => s.id === id).flatMap(s => s.seeds))
    return [...new Map(all.map(s => [s.seed, s])).values()]
  }
  const rows: string[] = []
  let held = 0
  for (const id of ids) {
    const head = seedsOf('head', id)
    const base = seedsOf('base', id)
    const holds = dropHolds(head, base)
    if (holds) held++
    rows.push(`| \`${id}\` | ${head.length} | ${scores(base)} | ${scores(head)} | ${holds ? '🔴 holds: search regression' : '⚪ seed noise'} |`)
    console.log(`${id}: ${base.length} seeds before ${scores(base)} → after ${scores(head)}: ${holds ? 'the drop holds' : 'noise'}`)
  }
  const md = ids.length
    ? ['', '## Drops confirmed with more seeds', '', 'Each scenario with a search regression, run again with extra seeds on both engines. The drop holds when those seeds together rank lower than luck explains (1 in 100).', '', '| Scenario | Seeds | Before | After | Verdict |', '|---|---|---|---|---|', ...rows, '']
    : ['', '## Drops confirmed with more seeds', '', 'No search regression to confirm.', '']
  if (values.md) writeFileSync(values.md, md.join('\n'))
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md.join('\n'))
  if (held) {
    console.error(`[confirm] ${held} search regression(s) hold with more seeds`)
    process.exitCode = 1
  }
}

main()
