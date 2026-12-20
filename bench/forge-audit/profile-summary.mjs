// Aggregates forge_profile.rs output (JSONL) into stage shares and counters.
//   node bench/forge-audit/profile-summary.mjs <profile.jsonl>
import { readFileSync } from 'node:fs'
const rows = process.argv.slice(2).flatMap(f => readFileSync(f, 'utf8').trim().split('\n')).flatMap(l => { try { return [JSON.parse(l)] } catch { return [] } })
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(p * (s.length - 1))] }
const sum = (parts) => { const st = {}, ct = {}; for (const p of [parts].flat()) { if (!p) continue; for (const s of p.stages) st[s.stage] = (st[s.stage] || 0) + s.ms; for (const [k, v] of Object.entries(p.counts)) ct[k] = (ct[k] || 0) + v } return { st, ct } }
const phases = { new: [], generations: [], hammers: [], finalTemper: [], finalReport: [] }
for (const r of rows) for (const k of Object.keys(phases)) phases[k].push(sum(r.probes[k]))
const total = (list, key) => list.reduce((a, x) => a + (x.st[key] || 0), 0)
const ctotal = (list, key) => list.reduce((a, x) => a + (x.ct[key] || 0), 0)
const g = phases.generations
const genMs = total(g, 'generation')
const share = k => (100 * total(g, k) / genMs).toFixed(1) + '%'
console.log(`orders ${rows.length}`)
console.log('engine construction (ms) p50/p95:', q(rows.map(r => r.newMs), .5).toFixed(0), q(rows.map(r => r.newMs), .95).toFixed(0), '· parse JSON p50', q(rows.map(r => r.parseMs), .5).toFixed(0))
const n = phases.new
for (const k of ['new_items', 'new_pools', 'new_prune', 'new_short_pools', 'new_set_rank', 'new_population', 'new_alloys']) console.log(`  ${k}: ${(100 * total(n, k) / rows.reduce((a, r) => a + r.newMs, 0)).toFixed(1)}% of construction`)
console.log('per generation ms (24 islands) p50/p95:', q(rows.map(r => r.genMsTotal / r.gens), .5).toFixed(1), q(rows.map(r => r.genMsTotal / r.gens), .95).toFixed(1))
console.log('generation time shares:')
for (const k of ['evolve_make', 'eval_miss', 'eval_sets_pet', 'eval_exo', 'eval_alloc', 'eval_runes', 'eval_realloc', 'eval_finish', 'evolve_select_mutate', 'evolve_immigrants', 'evolve_dedup', 'evolve_sort', 'evolve_restart', 'update_hall', 'migrate']) console.log(`  ${k}: ${share(k)}`)
const evalMiss = total(g, 'eval_miss'), evalN = ctotal(g, 'cache_miss')
console.log('eval cost µs (generations):', (1000 * evalMiss / evalN).toFixed(2), '· rune iterations/eval', (ctotal(g, 'rune_loop_iters') / ctotal(g, 'alloc_calls')).toFixed(2))
const hm = phases.finalTemper
console.log('eval cost µs (final temper):', (1000 * total(hm, 'eval_miss') / ctotal(hm, 'cache_miss')).toFixed(2))
const c = k => ctotal(g, k)
console.log('cache hit rate generations', (100 * c('cache_hit') / c('make')).toFixed(2) + '%', '· hammers', (100 * ctotal(phases.hammers, 'cache_hit') / ctotal(phases.hammers, 'make')).toFixed(1) + '%', '· final temper', (100 * ctotal(hm, 'cache_hit') / ctotal(hm, 'make')).toFixed(1) + '%', '· cache clears in final temper', ctotal(hm, 'cache_clear'))
console.log('offspring better than parent', (100 * c('offspring_better') / c('offspring')).toFixed(2) + '%', '· equal', (100 * c('offspring_equal') / c('offspring')).toFixed(2) + '%', '· same genes', (100 * c('offspring_same_genes') / c('offspring')).toFixed(2) + '%')
console.log('point mutation', (100 * c('op_point') / c('offspring')).toFixed(1) + '% of offspring, improves', (100 * c('op_point_better') / c('op_point')).toFixed(2) + '%', '· set drop', (100 * c('op_set') / c('offspring')).toFixed(1) + '%, improves', (100 * c('op_set_better') / c('op_set')).toFixed(2) + '%')
console.log('dedup replaced', (100 * c('dedup_replaced') / c('make')).toFixed(2) + '%', '· immigrants', (100 * c('immigrants') / c('make')).toFixed(2) + '%', '· restarts', c('restarts'), 'restart individuals', (100 * c('restart_individuals') / c('make')).toFixed(1) + '%')
const tiers = ['eval_illegal', 'eval_condition', 'eval_deficit', 'eval_met'], tt = tiers.reduce((a, k) => a + c(k), 0)
console.log('evaluated tiers (generations):', tiers.map(k => `${k.slice(5)} ${(100 * c(k) / tt).toFixed(1)}%`).join(' · '))
const pn = phases.new
console.log('pools: catalog items p50', q(rows.map((r, i) => n[i].ct.catalog_items), .5), '· pool items before/after prune p50', q(rows.map((r, i) => n[i].ct.pool_items_before_prune), .5), q(rows.map((r, i) => n[i].ct.pool_items), .5), '· short pool items p50', q(rows.map((r, i) => n[i].ct.short_pool_items), .5), '· ranked sets p50', q(rows.map((r, i) => n[i].ct.ranked_sets || 0), .5), '· alloys', q(rows.map((r, i) => n[i].ct.alloy_pool || 0), .5))
const rep = phases.finalReport
console.log('report() per call ms p50', q(rows.map(r => r.reportMsTotal / r.gens), .5).toFixed(2), 'p95', q(rows.map(r => r.reportMsTotal / r.gens), .95).toFixed(2), '· split:', ['results_exos', 'results_sets_clone', 'results_compute_stats'].map(k => `${k} ${(100 * total(rep, k) / total(rep, 'results')).toFixed(0)}%`).join(' '))
console.log('report share of a 150 ms step (native):', (100 * q(rows.map(r => r.reportMsTotal / r.gens), .5) / 150).toFixed(1) + '%')
console.log('gen0 best still unmet (negative):', rows.filter(r => r.gen0Best < 0).length, '/', rows.length)
console.log('heap MB peak p50/max', q(rows.map(r => r.heap.peak / 2 ** 20), .5).toFixed(0), Math.max(...rows.map(r => r.heap.peak / 2 ** 20)).toFixed(0), '· engine (after new - before) p50', q(rows.map(r => (r.heap.afterNew - r.heap.beforeNew) / 2 ** 20), .5).toFixed(0))
