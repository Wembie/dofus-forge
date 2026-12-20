// Paired comparison of two anytime-wasm.mjs labels over the same order and
// seed: which one ends better (every minimum met first, then minimums met,
// then score), the score at each checkpoint, and the time to reach the
// other label's final level. Wall-clock runs are not deterministic (a step
// is a time budget), so a single pair is noise: read the counts.
//   node bench/forge-audit/compare.mjs --a control --b early-hammer --runs dir/*.jsonl ...
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const { values, positionals } = parseArgs({ options: { a: { type: 'string' }, b: { type: 'string' }, at: { type: 'string', default: '2000,3000,5000,10000,20000,30000' } }, allowPositionals: true })
const runs = positionals.flatMap(f => readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)))
const pick = label => new Map(runs.filter(r => r.label === label).map(r => [`${r.id}#${r.seed}`, r]))
const A = pick(values.a), B = pick(values.b)

const key = p => p ? [p.bestValid != null ? 1 : 0, p.met ?? 0, p.bestValid ?? p.best ?? -Infinity] : [0, 0, -Infinity]
const cmp = (x, y) => x[0] - y[0] || x[1] - y[1] || (Math.abs(x[2] - y[2]) <= 1e-6 * Math.max(1, Math.abs(y[2])) ? 0 : x[2] - y[2])
const finalOf = r => ({ bestValid: r.final.bestValid, best: r.final.bestScore, met: r.final.requirementsMet })
const at = (r, ms) => { let cur = null; for (const t of r.timeline) { if (t.at > ms) break; cur = t } return cur }

const tally = () => ({ better: 0, equal: 0, worse: 0 })
const final = tally(), byTime = Object.fromEntries(values.at.split(',').map(ms => [ms, tally()]))
const worse = [], better = []
for (const [k, a] of A) {
  const b = B.get(k)
  if (!b) continue
  const c = cmp(key(finalOf(b)), key(finalOf(a)))
  if (c > 0) { final.better++; better.push(k) } else if (c < 0) { final.worse++; worse.push(k) } else final.equal++
  for (const ms of Object.keys(byTime)) {
    const cc = cmp(key(at(b, +ms)), key(at(a, +ms)))
    byTime[ms][cc > 0 ? 'better' : cc < 0 ? 'worse' : 'equal']++
  }
}
console.log(`${values.b} vs ${values.a} (pairs: ${final.better + final.equal + final.worse})`)
console.log(`final: better ${final.better} · equal ${final.equal} · worse ${final.worse}`)
for (const [ms, t] of Object.entries(byTime)) console.log(`at ${ms / 1000} s: better ${t.better} · equal ${t.equal} · worse ${t.worse}`)
if (better.length) console.log(`better: ${better.join(' ')}`)
if (worse.length) console.log(`worse: ${worse.join(' ')}`)
