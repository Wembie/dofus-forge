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
      // One more Worker that only polishes copies of the best builds the
      // search Workers report (temper passes of this length), never feeding
      // anything back: each run then also writes a `<label>+p` line, the same
      // search with the polisher's builds counted too.
      polisher: { type: 'boolean', default: false }, 'polish-ms': { type: 'string', default: '250' },
      // Turbo scouts: this many more search Workers, each its own search
      // (own seed, outside the migration ring), whose builds count in the
      // `+p` line too and feed the polisher.
      scouts: { type: 'string', default: '0' },
      // A second polisher, fed the same builds, running the engine's
      // polish() (the turbo polisher's own moves) instead of temper(): its
      // builds count in a `<label>+q` line, the same search again, so +p
      // and +q compare the two polishers exactly.
      // (--b-method temper makes both polishers the same: the noise floor.)
      'polisher-b': { type: 'boolean', default: false }, 'b-method': { type: 'string', default: 'polish' }, 'b-polish-ms': { type: 'string', default: '' },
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
      const schedule = { early: values['early-hammers'] ? values['early-hammers'].split(',').map(Number) : [], stepMs: Number(values['step-ms']), hammerMs: Number(values['hammer-ms']), feed: values.polisher || values['polisher-b'], bMethod: values['b-method'], bPolishMs: Number(values['b-polish-ms'] || values['polish-ms']), polishMs: Number(values['polish-ms']) }
      const { polished, polishedB, ...run } = await runOnce({ prepared, bytes, wasmDir, workers, seconds, seed, temperMs: Number(values['temper-ms']), schedule, polisher: values.polisher, polisherB: values['polisher-b'], scouts: Number(values.scouts) })
      const line = { label: values.label, id: input.id, group: input.group, seed, workers, islands: Number(values.islands), seconds, items: input.items.length, preparedBytes: prepared.length, ...run }
      appendFileSync(values.out, JSON.stringify(line) + '\n')
      if (polished) appendFileSync(values.out, JSON.stringify({ ...line, label: `${values.label}+p`, ...polished }) + '\n')
      if (polishedB) appendFileSync(values.out, JSON.stringify({ ...line, label: `${values.label}+q`, ...polishedB }) + '\n')
      const ttff = run.firstValidMs == null ? '—' : `${(run.firstValidMs / 1000).toFixed(2)} s`
      console.error(`[anytime] ${input.id} seed ${seed}: ready ${(run.readyMs / 1000).toFixed(2)} s, first valid ${ttff}, best ${run.final.bestScore?.toFixed(1)}, ${run.evalsPerSec.toFixed(0)} evals/s`)
    }
  }
}

function runOnce({ prepared, bytes, wasmDir, workers, seconds, seed, temperMs, schedule, polisher, polisherB = false, scouts = 0 }) {
  return new Promise((done, fail) => {
    const t0 = now()
    const team = []
    const steps = Array.from({ length: workers }, () => [])
    const inits = []
    const finals = []
    let ready = 0
    let readyAt = null
    let finishing = false
    // Turbo extras, each starting as soon as its engine is built: the
    // polisher (fed every build a search Worker or scout reports among its
    // top ones, once) and the scouts. Their steps and finals stay apart.
    const extras = []
    const fed = new Set()
    const feed = top => {
      const fresh = (top ?? []).filter(b => { const k = JSON.stringify(b); return !fed.has(k) && fed.add(k) })
      if (fresh.length && !finishing) extras.forEach(x => { if (x.role !== 'scout') x.w.postMessage({ type: 'feed', builds: fresh }) })
    }
    const end = () => {
      if (finals.length < workers || extras.some(x => !x.final)) return
      team.forEach(x => x.terminate())
      extras.forEach(x => x.w.terminate())
      const base = summarize({ t0, readyAt, steps, inits, finals })
      if (!extras.length) return done(base)
      const line = group => {
        const xs = extras.filter(x => x.group === group)
        if (!xs.length) return undefined
        const extraSteps = xs.flatMap(x => x.steps.map(s => ({ ...s, worker: x.key })))
        const turbo = summarize({ t0, readyAt, steps, inits, finals, extraSteps, extraFinals: xs.map(x => x.final) })
        return { firstValidMs: turbo.firstValidMs, checkpoints: turbo.checkpoints, timeline: turbo.timeline, final: turbo.final, extras: xs.map(x => ({ role: x.role, init: x.init, steps: x.steps.length, memoryBytes: x.final.memoryBytes })) }
      }
      done({ ...base, polished: line('p'), polishedB: line('q') })
    }
    const finish = () => {
      if (finishing) return
      finishing = true
      team.forEach(w => w.postMessage({ type: 'finish', temperMs }))
      extras.forEach(x => x.w.postMessage({ type: 'finish', temperMs }))
    }
    const roles = [...(polisher ? ['polish'] : []), ...(polisherB ? ['polishB'] : []), ...Array.from({ length: scouts }, () => 'scout')]
    roles.forEach((role, k) => {
      const x = { role, group: role === 'polishB' ? 'q' : 'p', key: `${role}${k}`, steps: [], final: null, init: null }
      // Both polishers share a seed: they differ only in their moves.
      const own = role === 'scout' ? k : 0
      x.w = new Worker(fileURLToPath(import.meta.url), { workerData: { wasmDir, bytes, seed: (seed * 0x9E3779B9 + 977 + own) >>> 0, schedule, role: role === 'scout' ? 'search' : 'polish', method: role === 'polishB' ? schedule.bMethod : 'temper', polishMs: role === 'polishB' ? schedule.bPolishMs : schedule.polishMs } })
      x.w.on('error', fail)
      x.w.on('message', msg => {
        if (msg.type === 'ready') {
          x.init = { ...msg.timings, at: msg.at - t0 }
          x.w.postMessage({ type: 'run' })
        } else if (msg.type === 'step') {
          x.steps.push({ ...msg.step, at: msg.step.at - t0, top: undefined })
          if (role === 'scout') feed(msg.step.top)
        } else if (msg.type === 'tempered') {
          x.final = { ...msg.final, at: msg.at - t0 }
          end()
        }
      })
      // Scouts build their engines once the search runs: eight engines built
      // at once took 40% longer each and started the search 330 ms later.
      if (role !== 'scout') x.w.postMessage({ type: 'init', prepared })
      extras.push(x)
    })
    for (let i = 0; i < workers; i++) {
      const w = new Worker(fileURLToPath(import.meta.url), { workerData: { wasmDir, bytes, seed: (seed * 0x9E3779B9 + i) >>> 0, schedule } })
      w.on('error', fail)
      w.on('message', msg => {
        if (msg.type === 'ready') {
          inits.push({ worker: i, ...msg.timings, at: msg.at - t0 })
          if (++ready === workers) {
            readyAt = now()
            team.forEach(x => x.postMessage({ type: 'run' }))
            extras.forEach(x => { if (x.role === 'scout') x.w.postMessage({ type: 'init', prepared }) })
            setTimeout(finish, Math.max(0, seconds * 1000 - (readyAt - t0)))
          }
        } else if (msg.type === 'step') {
          steps[i].push({ ...msg.step, at: msg.step.at - t0, top: undefined })
          if (msg.emigrants?.length && !finishing) team[(i + 1) % workers].postMessage({ type: 'inject', builds: msg.emigrants })
          feed(msg.step.top)
        } else if (msg.type === 'tempered') {
          finals.push({ worker: i, ...msg.final, at: msg.at - t0 })
          end()
        }
      })
      team.push(w)
      w.postMessage({ type: 'init', prepared })
    }
  })
}

const CHECKPOINTS = [100, 250, 500, 1000, 2000, 3000, 5000, 10000, 20000, 30000, 60000]

function summarize({ t0, readyAt, steps, inits, finals, extraSteps = [], extraFinals = [] }) {
  // Merged best over the Workers at every step end, in time order (with
  // the turbo extras', when given, keyed by name).
  const events = steps.flatMap((list, w) => list.map(s => ({ ...s, worker: w }))).concat(extraSteps).sort((a, b) => a.at - b.at)
  const search = events.filter(e => typeof e.worker === 'number')
  const latest = new Map()
  const timeline = []
  let firstValidMs = null
  for (const e of events) {
    latest.set(e.worker, e)
    let best = -Infinity, bestValid = null, met = 0
    const take = s => {
      if (s.bestScore > best) { best = s.bestScore; met = s.requirementsMet }
      if (s.bestValid != null && (bestValid == null || s.bestValid > bestValid)) bestValid = s.bestValid
    }
    for (const [w, s] of latest) if (typeof w === 'number') take(s)
    // As the site (withPolished in useForge.ts): a turbo extra's best counts
    // only when it meets every minimum, or as many as the search's best.
    const floorValid = bestValid, floorMet = met
    for (const [w, s] of latest) if (typeof w !== 'number' && (s.bestValid != null || (floorValid == null && s.requirementsMet >= floorMet))) take(s)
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
  const stepMs = search.map(e => e.stepMs).sort((a, b) => a - b)
  const q = p => stepMs.length ? stepMs[Math.min(stepMs.length - 1, Math.floor(p * stepMs.length))] : null
  const searchEnd = Math.max(...steps.map(l => l.length ? l[l.length - 1].at : 0))
  const evaluations = steps.reduce((sum, l) => sum + (l.length ? l[l.length - 1].evaluations : 0), 0)
  const generations = steps.map(l => l.length ? l[l.length - 1].generation : 0)
  const searchSec = (searchEnd - (readyAt - t0)) / 1000
  const pick = list => list.reduce((b, f) => (f.bestScore > (b?.bestScore ?? -Infinity) ? f : b), null)
  const own = pick(finals), ownValid = finals.some(f => f.bestValid != null)
  const all = [...finals, ...extraFinals.filter(f => f.bestValid != null || (!ownValid && f.requirementsMet >= (own?.requirementsMet ?? 0)))]
  const finalBest = all.reduce((b, f) => (f.bestScore > (b?.bestScore ?? -Infinity) ? f : b), null)
  const finalValid = all.filter(f => f.bestValid != null).reduce((b, f) => (b == null || f.bestValid > b ? f.bestValid : b), null)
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
    hammerMs: search.filter(e => e.hammered).map(e => e.hammerMs),
    reportMs: { p50: [...search.map(e => e.reportMs)].sort((a, b) => a - b)[Math.floor(search.length / 2)] ?? null },
    elu: finals.map(f => f.elu),
    memoryBytes: finals.map(f => f.memoryBytes),
    final: { bestScore: finalBest?.bestScore ?? null, bestValid: finalValid, requirementsMet: finalBest?.requirementsMet ?? null, requirementsTotal: finalBest?.requirementsTotal ?? null, at: Math.max(...all.map(f => f.at)), best: finalBest?.best ?? null },
  }
}

async function worker() {
  const { wasmDir, bytes, seed, schedule, role, method = 'temper', polishMs = schedule.polishMs } = workerData
  const early = new Set(schedule.early)
  let earlyDone = 0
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
    // With a polisher: the top builds too, for the main thread to feed it.
    const top = schedule.feed ? copy.results.slice(0, 3).map(r => r.equipped) : undefined
    parentPort.postMessage({ type: 'step', step: { at: now(), stepMs, hammered, hammerMs, reportMs, ...s, best: undefined, top }, emigrants })
    setTimeout(loop, 0)
  }
  // The polisher: temper passes on its own hall (the fed builds, its own
  // starting population and the alloys), one report each.
  const polishLoop = () => {
    if (!running) return
    const a = now()
    const report = forge[method](polishMs)
    const stepMs = now() - a
    parentPort.postMessage({ type: 'step', step: { at: now(), stepMs, hammered: false, hammerMs: 0, reportMs: 0, ...summary(report), best: undefined } })
    setTimeout(polishLoop, 0)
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
      if (role === 'polish') polishLoop()
      else loop()
    } else if (msg.type === 'inject' || msg.type === 'feed') {
      forge?.inject(msg.builds)
    } else if (msg.type === 'finish') {
      running = false
      const report = forge.temper(msg.temperMs)
      const elu = performance.eventLoopUtilization(elu0)
      parentPort.postMessage({ type: 'tempered', at: now(), final: { ...summary(report), elu: elu.utilization, memoryBytes: exports.memory.buffer.byteLength } })
    }
  })
}

if (isMainThread) await main()
else await worker()
