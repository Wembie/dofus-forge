// The bench's Markdown report: one table per group, then each scenario's
// best build. Printed by run.ts, written to bench/forge/.work/ and, in CI,
// to the job summary.
import { GROUPS, type Group } from './scenario.ts'
import type { BenchRun, Build, ScenarioResult } from './results.ts'
import { scenarioPct, summarize, type Comparison, type ScenarioDelta, type Verdict } from './compare.ts'

const ICON: Record<Verdict, string> = { better: '🟢 better', equal: '⚪ equal', worse: '🔴 worse', broken: '💥 broken', new: '🆕 new' }

export const median = (values: number[]): number | null => {
  if (!values.length) return null
  const s = [...values].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

const num = (n: number | null | undefined, digits = 0) => n == null ? '—' : n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })
const signed = (n: number | null | undefined, digits = 0) => n == null || Math.abs(n) < 1e-6 ? '' : ` (${n > 0 ? '+' : ''}${num(n, digits)})`
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`
const pct = (n: number | null | undefined) => n == null ? '—' : Math.abs(n) < 0.005 ? '=' : `${n > 0 ? '+' : '−'}${Math.abs(n).toFixed(2)}%`

function row(s: ScenarioResult, d: ScenarioDelta | undefined): string {
  const valid = s.seeds.filter(r => r.validScore != null).length
  const scores = s.seeds.map(r => r.best?.score).filter((v): v is number => v != null)
  const met = s.seeds.map(r => r.best ? r.best.met : null)
  const total = s.seeds.find(r => r.best)?.best?.total ?? 0
  const scoreDelta = median((d?.seeds ?? []).map(x => x.score).filter((v): v is number => v != null))
  const before = median((d?.seeds ?? []).map(x => x.before).filter((v): v is number => v != null))
  const change = d && d.seeds.some(x => x.pct != null) ? `${pct(scenarioPct(d))}${d.seeds.length > 1 ? ` (${d.seeds.map(x => pct(x.pct)).join(' · ')})` : ''}` : ''
  const firstValid = median(s.seeds.map(r => r.firstValid?.temper ? null : r.firstValid?.generation).filter((v): v is number => v != null))
  const temperOnly = firstValid == null && s.seeds.some(r => r.firstValid?.temper)
  const time = median(s.seeds.map(r => r.ms.total)) ?? 0
  const ref = s.seeds[0]?.reference?.build
  return `| \`${s.id}\` | ${s.title} | ${valid}/${s.seeds.length} | ${before != null ? `${num(before)} → ` : ''}${num(median(scores))}${signed(scoreDelta)} | ${change} | ${met.map(m => m ?? '—').join(' · ')}/${total} | ${temperOnly ? 'temper' : num(firstValid)} | ${seconds(time)} | ${ref ? `${num(ref.score)}${ref.valid ? ' ✓' : ` (${ref.met}/${ref.total})`}` : ''} | ${d ? ICON[d.verdict] : ''} |`
}

function buildLines(b: Build): string[] {
  const stats = Object.entries(b.stats).map(([k, v]) => `${k} ${num(v)}`).join(' · ')
  const items = b.items.map(i => `${i.slot}: ${i.name}${i.dracorune ? ` [${i.dracorune}]` : ''}${b.exo[i.slot] ? ` +1 ${b.exo[i.slot].toUpperCase()}` : ''}${b.runes[i.slot] ? ` (${b.runes[i.slot]})` : ''}`)
  return [`score ${num(b.score)} · ${b.met}/${b.total} minimums${b.valid ? ' ✓' : ''}`, '', stats, '', ...items.map(i => `- ${i}`)]
}

export function renderReport(run: BenchRun, comparison: Comparison, against = 'the committed baseline'): string {
  const deltas = new Map(comparison.deltas.map(d => [d.id, d]))
  const c = comparison.counts
  const sum = summarize(comparison)
  const out = [
    `# Forge bench — ${run.tier}`,
    '',
    `Data ${run.pin.gameVersion} (\`${run.pin.commit.slice(0, 8)}\`) · engine \`${run.engine.slice(0, 8)}\` · ${run.generations} generations + final tempering · ${run.scenarios.length} scenarios · ${run.date}`,
    '',
    comparison.mismatch
      ? `> ⚠️ Not compared: ${comparison.mismatch}. Regenerate the baseline (\`pnpm bench:forge --tier ${run.tier} --update\`).`
      : `**${c.better} better · ${c.equal} equal · ${c.worse} worse · ${c.broken} broken · ${c.new} new** vs ${against}${comparison.missing.length ? ` · not run: ${comparison.missing.join(', ')}` : ''}`,
    ...(sum.compared ? ['', `Score change: **median ${pct(sum.median)} · mean ${pct(sum.mean)}** over ${sum.compared} scenarios · biggest gain \`${sum.best!.id}\` ${pct(sum.best!.pct)} · biggest drop \`${sum.worst!.id}\` ${pct(sum.worst!.pct)} · seeds that now meet every minimum: ${sum.gained}, that no longer do: ${sum.lost}`] : []),
    '',
    'Score: median over seeds, before → after (Δ). Δ %: median over seeds (each seed), only between builds of the same kind (both meeting every minimum or both not). Minimums: met per seed / total. First valid: generation of the first build meeting every minimum ("temper" when only the final temper found one). Time: wall clock on this machine (not compared). Explore: the real build scored with the same order.',
  ]
  for (const group of Object.keys(GROUPS) as Group[]) {
    const list = run.scenarios.filter(s => s.group === group)
    if (!list.length) continue
    out.push('', `## ${GROUPS[group]}`, '', '| Scenario | Order | Valid | Score | Δ % | Minimums | First valid | Time | Explore | Verdict |', '|---|---|---|---|---|---|---|---|---|---|')
    for (const s of list) out.push(row(s, deltas.get(s.id)))
  }
  const notes = comparison.deltas.filter(d => d.notes.length)
  if (notes.length) {
    out.push('', '## Changes', '')
    for (const d of notes) out.push(`- \`${d.id}\` ${ICON[d.verdict]}: ${d.notes.join('; ')}`)
  }
  out.push('', '## Best builds', '')
  for (const s of run.scenarios) {
    const best = s.seeds.reduce<Build | null>((acc, r) => (r.best && (!acc || r.best.score > acc.score) ? r.best : acc), null)
    if (!best) continue
    out.push(`<details><summary><code>${s.id}</code> — ${s.title}</summary>`, '', ...buildLines(best))
    const ref = s.seeds[0]?.reference
    if (ref?.build) out.push('', '**Explore build, same order:**', '', ...buildLines(ref.build))
    if (ref?.unreachable.length) out.push('', `Explore pieces outside the catalog: ${ref.unreachable.join(', ')}`)
    out.push('', '</details>')
  }
  return out.join('\n') + '\n'
}
