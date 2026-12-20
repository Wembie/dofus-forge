// Wall-clock harness for the Forge audit: runs prepared orders through the
// real WASM engine in Node worker threads (V8, the engine Chrome runs), driven
// the way src/workers/optimizer.worker.ts and useForge.ts drive the site's
// Workers: 150 ms steps, a 250 ms hammer every 30 generations, ring migration
// every 41 generations through the main thread, then a final temper. Unlike
// bench/forge (deterministic, generation-based), this measures what a player
// waits for: time to the first build meeting every minimum, the best score at
// fixed times, throughput, step lengths, engine memory.
//
//   node bench/forge-audit/anytime-wasm.mjs --wasm <pkg dir> --out <file.jsonl>
//        [--seconds 30] [--workers 4] [--islands 24] [--seeds 1,2,3] [--temper-ms 3000] <input.json> ...
//
// Inputs come from prepare-inputs.ts. Seeds are fixed, but thread timing makes
// runs non-deterministic: compare medians over several seeds.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { readFileSync, appendFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL, fileURLToPath } from 'node:url'

const HAMMER_EVERY = 30
const MIGRATION_EVERY = 41
const ENGINE_BASE_BYTES = 24 * 2 ** 20
const ENGINE_BYTES_PER_JSON_BYTE = 2.2
const now = () => performance.timeOrigin + performance.now()

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      wasm: { type: 'string' }, out: { type: 'string' },
      seconds: { type: 'string', default: '30' }, workers: { type: 'string', default: '4' },
      islands: { type: 'string', default: '24' }, seeds: { type: 'string', default: '1,2,3' },
      'temper-ms': { type: 'string', default: '3000' }, label: { type: 'string', default: '' },
      // Experiment knobs (driver schedule only, the engine is untouched):
      // generations that also get a hammer pass before the regular every-30
      // ones (e.g. 1,2,4,8,16), and the step budget.
      'early-hammers': { type: 'string', default: '' }, 'step-ms': { type: 'string', default: '150' },
      'hammer-ms': { type: 'string', default: '250' },
      // Early polish on copies (WasmForge.polish), after the report, as the site's Worker.
      'early-polish': { type: 'string', default: '' }, 'polish-ms': { type: 'string', default: '250' },
    },
  })
  const wasmDir = resolve(values.wasm)
  const bytes = readFileSync(join(wasmDir, 'dofus_forge_optimizer_bg.wasm'))
  const workers = Number(values.workers)
  const seconds = Number(values.seconds)
  for (const file of positionals) {
    const text = readFileSync(file, 'utf8')
    const input = JSON.parse(text)
    // What a Worker receives: the prepared order as one JSON string.
    const prepared = JSON.stringify({ config: { ...input.config, islands: Number(values.islands) }, items: input.items, sets: input.sets, base: input.base })
    for (const seed of values.seeds.split(',').map(Number)) {
      const schedule = { early: values['early-hammers'] ? values['early-hammers'].split(',').map(Number) : [], stepMs: Number(values['step-ms']), hammerMs: Number(values['hammer-ms']), polish: values['early-polish'] ? values['early-polish'].split(',').map(Number) : [], polishMs: Number(values['polish-ms']) }
      const run = await runOnce({ prepared, bytes, wasmDir, workers, seconds, seed, temperMs: Number(values['temper-ms']), schedule })
      const line = { label: values.label, id: input.id, group: input.group, seed, workers, islands: Number(values.islands), seconds, items: input.items.length, preparedBytes: prepared.length, ...run }
      appendFileSync(values.out, JSON.stringify(line) + '\n')
      const ttff = run.firstValidMs == null ? '—' : `${(run.firstValidMs / 1000).toFixed(2)} s`
      console.error(`[anytime] ${input.id} seed ${seed}: ready ${(run.readyMs / 1000).toFixed(2)} s, first valid ${ttff}, best ${run.final.bestScore?.toFixed(1)}, ${run.evalsPerSec.toFixed(0)} evals/s`)
    }
  }
}

function runOnce({ prepared, bytes, wasmDir, workers, seconds, seed, temperMs, schedule }) {
  return new Promise((done, fail) => {
    const t0 = now()
    const team = []
    const steps = Array.from({ length: workers }, () => [])
    const inits = []
    const finals = []
    let ready = 0
    let readyAt = null
    let finishing = false
    const finish = () => {
      if (finishing) return
      finishing = true
      team.forEach(w => w.postMessage({ type: 'finish', temperMs }))
    }
    for (let i = 0; i < workers; i++) {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { wasmDir, bytes, seed: (seed * 0x9E3779B9 + i) >>> 0, schedule } })
      w.on('error', fail)
      w.on('message', msg => {
        if (msg.type === 'ready') {
          inits.push({ worker: i, ...msg.timings, at: msg.at - t0 })
          if (++ready === workers) {
            readyAt = now()
            team.forEach(x => x.postMessage({ type: 'run' }))
            setTimeout(finish, Math.max(0, seconds * 1000 - (readyAt - t0)))
          }
        } else if (msg.type === 'step') {
          steps[i].push({ ...msg.step, at: msg.step.at - t0 })
          if (msg.emigrants?.length && !finishing) team[(i + 1) % workers].postMessage({ type: 'inject', builds: msg.emigrants })
        } else if (msg.type === 'tempered') {
          finals.push({ worker: i, ...msg.final, at: msg.at - t0 })
          if (finals.length === workers) {
            team.forEach(x => x.terminate())
            done(summarize({ t0, readyAt, steps, inits, finals }))
          }
        }
      })
      team.push(w)
      w.postMessage({ type: 'init', prepared })
    }
  })
}

const CHECKPOINTS = [100, 250, 500, 1000, 2000, 3000, 5000, 10000, 20000, 30000, 60000]

function summarize({ t0, readyAt, steps, inits, finals }) {
  // Merged best over the Workers at every step end, in time order.
  const events = steps.flatMap((list, w) => list.map(s => ({ ...s, worker: w }))).sort((a, b) => a.at - b.at)
  const latest = new Map()
  const timeline = []
  let firstValidMs = null
  for (const e of events) {
    latest.set(e.worker, e)
    let best = -Infinity, bestValid = null, met = 0
    for (const s of latest.values()) {
      if (s.bestScore > best) { best = s.bestScore; met = s.requirementsMet }
      if (s.bestValid != null && (bestValid == null || s.bestValid > bestValid)) bestValid = s.bestValid
    }
    if (bestValid != null && firstValidMs == null) firstValidMs = e.at
    const last = timeline[timeline.length - 1]
    if (!last || last.best !== best || last.bestValid !== bestValid) timeline.push({ at: e.at, best, bestValid, met })
  }
  const at = ms => {
    let cur = null
    for (const p of timeline) { if (p.at <= ms) cur = p; else break }
    return cur && { best: cur.best, bestValid: cur.bestValid, met: cur.met }
  }
  const checkpoints = CHECKPOINTS.map(ms => ({ ms, ...at(ms) }))
  const stepMs = events.map(e => e.stepMs).sort((a, b) => a - b)
  const q = p => stepMs.length ? stepMs[Math.min(stepMs.length - 1, Math.floor(p * stepMs.length))] : null
  const searchEnd = Math.max(...steps.map(l => l.length ? l[l.length - 1].at : 0))
  const evaluations = steps.reduce((sum, l) => sum + (l.length ? l[l.length - 1].evaluations : 0), 0)
  const generations = steps.map(l => l.length ? l[l.length - 1].generation : 0)
  const searchSec = (searchEnd - (readyAt - t0)) / 1000
  const finalBest = finals.reduce((b, f) => (f.bestScore > (b?.bestScore ?? -Infinity) ? f : b), null)
  const finalValid = finals.filter(f => f.bestValid != null).reduce((b, f) => (b == null || f.bestValid > b ? f.bestValid : b), null)
  return {
    readyMs: readyAt - t0,
    inits,
    firstValidMs,
    checkpoints,
    timeline,
    evaluations,
    generations,
    evalsPerSec: evaluations / Math.max(searchSec, 1e-9),
    gensPerSec: generations.reduce((a, b) => a + b, 0) / generations.length / Math.max(searchSec, 1e-9),
    stepMs: { p50: q(0.5), p95: q(0.95), max: stepMs[stepMs.length - 1] ?? null, n: stepMs.length },
    hammerMs: events.filter(e => e.hammered).map(e => e.hammerMs),
    reportMs: { p50: [...events.map(e => e.reportMs)].sort((a, b) => a - b)[Math.floor(events.length / 2)] ?? null },
    elu: finals.map(f => f.elu),
    memoryBytes: finals.map(f => f.memoryBytes),
    final: { bestScore: finalBest?.bestScore ?? null, bestValid: finalValid, requirementsMet: finalBest?.requirementsMet ?? null, requirementsTotal: finalBest?.requirementsTotal ?? null, at: Math.max(...finals.map(f => f.at)), best: finalBest?.best ?? null },
  }
}

async function worker() {
  const { wasmDir, bytes, seed, schedule } = workerData
  const early = new Set(schedule.early)
  let earlyDone = 0
  let polished = 0
  const t = { start: now() }
  const mod = await import(pathToFileURL(join(wasmDir, 'dofus_forge_optimizer.js')).href)
  const exports = mod.initSync({ module: new WebAssembly.Module(bytes) })
  mod.init_panic_hook()
  t.wasmMs = now() - t.start
  let forge = null
  let running = false
  let lastHammer = 0
  let lastMigration = 0
  const elu0 = performance.eventLoopUtilization()
  const summary = report => {
    let bestValid = null
    for (const r of report.results) if (r.meetsRequired && (bestValid == null || r.score > bestValid)) bestValid = r.score
    const top = report.results.reduce((b, r) => (b == null || r.score > b.score ? r : b), null)
    return { generation: report.generation, evaluations: report.evaluations, bestScore: report.bestScore, bestValid, requirementsMet: top?.requirementsMet ?? 0, requirementsTotal: top?.requirementsTotal ?? 0, best: top && { equipped: top.equipped, exo: top.exo, runes: top.runes, meetsRequired: top.meetsRequired } }
  }
  const loop = () => {
    if (!running) return
    const a = now()
    let report = forge.step(schedule.stepMs)
    let polish = false
    while (polished < schedule.polish.length && report.generation >= schedule.polish[polished]) {
      polished++
      polish = true
    }
    const stepMs = now() - a
    let hammered = false, hammerMs = 0
    const earlyDue = [...early].some(g => g > earlyDone && g <= report.generation)
    if (earlyDue || report.generation - lastHammer >= HAMMER_EVERY) {
      if (earlyDue) earlyDone = report.generation
      else lastHammer = report.generation
      const h = now()
      report = forge.temper(schedule.hammerMs)
      hammerMs = now() - h
      hammered = true
      polish = false
    }
    let emigrants
    const wave = Math.floor(report.generation / MIGRATION_EVERY)
    if (wave > lastMigration) {
      lastMigration = wave
      emigrants = forge.emigrants()
    }
    // The site's Worker serializes the whole report to the page: time the
    // same JSON-compatible copy (structured clone of `report`).
    const r = now()
    const copy = structuredClone(report)
    const reportMs = now() - r
    const s = summary(copy)
    parentPort.postMessage({ type: 'step', step: { at: now(), stepMs, hammered, hammerMs, reportMs, ...s, best: undefined }, emigrants })
    if (polish) forge.polish(schedule.polishMs)
    setTimeout(loop, 0)
  }
  parentPort.on('message', msg => {
    if (msg.type === 'init') {
      const a = now()
      const engine = JSON.parse(msg.prepared)
      t.parseMs = now() - a
      mod.reserve_memory?.(ENGINE_BASE_BYTES + ENGINE_BYTES_PER_JSON_BYTE * msg.prepared.length)
      const b = now()
      forge = new mod.WasmForge(engine.config, engine.items, engine.sets, engine.base, seed)
      t.constructMs = now() - b
      parentPort.postMessage({ type: 'ready', at: now(), timings: { wasmMs: t.wasmMs, parseMs: t.parseMs, constructMs: t.constructMs } })
    } else if (msg.type === 'run') {
      running = true
      loop()
    } else if (msg.type === 'inject') {
      forge?.inject(msg.builds)
    } else if (msg.type === 'finish') {
      running = false
      // As the site: the last tempering, tidy pass and (where the build has it) early polish's builds.
      const report = forge.finish ? forge.finish(msg.temperMs) : forge.temper(msg.temperMs)
      const elu = performance.eventLoopUtilization(elu0)
      parentPort.postMessage({ type: 'tempered', at: now(), final: { ...summary(report), elu: elu.utilization, memoryBytes: exports.memory.buffer.byteLength } })
    }
  })
}

if (isMainThread) await main()
else await worker()
