// Summarizes anytime-wasm.mjs runs (JSONL) per label: time to the first
// build meeting every minimum, best score at fixed times relative to a
// per-order reference (best build any run or the deterministic bench found),
// time to a competitive build, throughput and init split. Medians and p95
// over every order seed; a seed that never reaches a milestone counts as
// "not reached" (reported apart, never as a time).
//   node bench/forge-audit/analyze.mjs --runs a.jsonl [--runs b.jsonl] [--bench full-latest.json] [--json out.json]
import { readFileSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'

const { values } = parseArgs({ options: { runs: { type: 'string', multiple: true }, bench: { type: 'string', multiple: true }, json: { type: 'string' }, competitive: { type: 'string', default: '0.01' } } })
const runs = values.runs.flatMap(f => readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)))
const TOL = Number(values.competitive)

// A build's rank: every minimum met first, then minimums met, then score.
const key = (valid, met, score) => [valid ? 1 : 0, met ?? 0, score ?? -Infinity]
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

const reference = new Map()
const offer = (id, k) => { const cur = reference.get(id); if (!cur || cmp(k, cur) > 0) reference.set(id, k) }
for (const r of runs) {
  const f = r.final
  offer(r.id, key(f.bestValid != null, f.bestValid != null ? f.requirementsTotal : f.requirementsMet, f.bestValid ?? f.bestScore))
}
for (const file of values.bench ?? []) {
  const bench = JSON.parse(readFileSync(file, 'utf8'))
  for (const sc of bench.scenarios) for (const s of sc.seeds ?? []) {
    if (s.validScore != null) offer(sc.id, key(true, s.best.total, s.validScore))
    else if (s.best) offer(sc.id, key(false, s.best.met, s.best.score))
  }
}

const competitive = (id, p) => {
  const ref = reference.get(id)
  if (!ref || !p) return false
  const k = p.bestValid != null ? key(true, ref[1], p.bestValid) : key(false, p.met, p.best)
  if (k[0] !== ref[0] || k[1] < ref[1]) return false
  return k[2] >= ref[2] - TOL * Math.abs(ref[2])
}
const gap = (id, p) => {
  const ref = reference.get(id)
  if (!ref || !p) return null
  if (ref[0] && p.bestValid == null) return null
  const s = p.bestValid ?? p.best
  return (ref[2] - s) / Math.max(1, Math.abs(ref[2]))
}

const pct = (xs, p) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
const med = xs => pct(xs, 0.5)
const sec = v => v == null ? null : v / 1000
const fmt = (v, d = 2) => v == null ? '—' : typeof v === 'number' ? v.toFixed(d) : String(v)

const byLabel = new Map()
for (const r of runs) { const l = r.label || '(none)'; if (!byLabel.has(l)) byLabel.set(l, []); byLabel.get(l).push(r) }

const out = {}
for (const [label, list] of byLabel) {
  const firstValid = list.map(r => r.firstValidMs)
  const compAt = list.map(r => { const p = r.timeline.find(t => competitive(r.id, { ...t, met: t.met })); return p ? p.at : null })
  const cps = [...new Set(list.flatMap(r => r.checkpoints.map(c => c.ms)))]
  const atCheckpoint = Object.fromEntries(cps.filter(ms => ms <= Math.max(...list.map(r => r.seconds)) * 1000).map(ms => {
    const ps = list.map(r => r.checkpoints.find(c => c.ms === ms))
    const valid = ps.filter(p => p?.bestValid != null).length
    const comp = list.filter((r, i) => competitive(r.id, ps[i])).length
    const gaps = list.map((r, i) => gap(r.id, ps[i])).filter(Number.isFinite)
    return [ms, { validShare: valid / list.length, competitiveShare: comp / list.length, gapMedian: med(gaps), gapP95: pct(gaps, 0.95) }]
  }))
  const finalComp = list.filter(r => competitive(r.id, { bestValid: r.final.bestValid, best: r.final.bestScore, met: r.final.requirementsMet })).length
  const ready = list.map(r => r.readyMs)
  const parse = list.flatMap(r => r.inits.map(i => i.parseMs))
  const construct = list.flatMap(r => r.inits.map(i => i.constructMs))
  out[label] = {
    runs: list.length,
    orders: new Set(list.map(r => r.id)).size,
    readyMs: { p50: med(ready), p95: pct(ready, 0.95) },
    parseMs: { p50: med(parse), p95: pct(parse, 0.95) },
    constructMs: { p50: med(construct), p95: pct(construct, 0.95) },
    firstValidMs: { p50: med(firstValid.filter(x => x != null)), p95: pct(firstValid.filter(x => x != null), 0.95), notReached: firstValid.filter(x => x == null).length },
    competitiveMs: { p50: med(compAt.filter(x => x != null)), p95: pct(compAt.filter(x => x != null), 0.95), notReached: compAt.filter(x => x == null).length },
    finalCompetitiveShare: finalComp / list.length,
    evalsPerSec: { p50: med(list.map(r => r.evalsPerSec)) },
    gensPerSec: { p50: med(list.map(r => r.gensPerSec)) },
    stepMs: { p50: med(list.map(r => r.stepMs.p50)), p95: med(list.map(r => r.stepMs.p95)), worst: Math.max(...list.map(r => r.stepMs.max ?? 0)) },
    memoryMB: { p50: med(list.flatMap(r => r.memoryBytes).map(b => b / 2 ** 20)), max: Math.max(...list.flatMap(r => r.memoryBytes)) / 2 ** 20 },
    elu: { p50: med(list.flatMap(r => r.elu)) },
    atCheckpoint,
  }
  const o = out[label]
  console.log(`\n## ${label} — ${o.runs} runs, ${o.orders} orders`)
  console.log(`ready p50 ${fmt(sec(o.readyMs.p50))} s (p95 ${fmt(sec(o.readyMs.p95))}) · parse p50 ${fmt(o.parseMs.p50, 0)} ms · construct p50 ${fmt(o.constructMs.p50, 0)} ms (p95 ${fmt(o.constructMs.p95, 0)})`)
  console.log(`first valid p50 ${fmt(sec(o.firstValidMs.p50))} s p95 ${fmt(sec(o.firstValidMs.p95))} s, not reached ${o.firstValidMs.notReached}`)
  console.log(`competitive (≤${TOL * 100}% of reference) p50 ${fmt(sec(o.competitiveMs.p50))} s p95 ${fmt(sec(o.competitiveMs.p95))} s, not reached ${o.competitiveMs.notReached}; final competitive ${(o.finalCompetitiveShare * 100).toFixed(0)}%`)
  console.log(`throughput p50 ${fmt(o.evalsPerSec.p50, 0)} evals/s, ${fmt(o.gensPerSec.p50)} gens/s/worker · step p50 ${fmt(o.stepMs.p50, 0)} ms p95 ${fmt(o.stepMs.p95, 0)} worst ${fmt(o.stepMs.worst, 0)} · memory p50 ${fmt(o.memoryMB.p50, 0)} MB max ${fmt(o.memoryMB.max, 0)} · ELU ${fmt(o.elu.p50)}`)
  console.log('| t | valid | competitive | gap p50 | gap p95 |\n|---|---|---|---|---|')
  for (const [ms, c] of Object.entries(o.atCheckpoint)) console.log(`| ${ms / 1000} s | ${(c.validShare * 100).toFixed(0)}% | ${(c.competitiveShare * 100).toFixed(0)}% | ${fmt(c.gapMedian == null ? null : c.gapMedian * 100)}% | ${fmt(c.gapP95 == null ? null : c.gapP95 * 100)}% |`)
}
if (values.json) writeFileSync(values.json, JSON.stringify({ reference: Object.fromEntries(reference), labels: out }, null, 1))
