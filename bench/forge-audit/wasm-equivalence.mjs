// Checks that two WASM builds of the engine search identically: same prepared
// order, same seed, a fixed number of generations (no clock involved), then
// compares the whole report. For build-only changes (compiler flags, SIMD,
// data layout) that must not move a single build. Also times each build.
//   node bench/forge-audit/wasm-equivalence.mjs --a <pkg dir> --b <pkg dir> [--gens 40] [--seed 7] <input.json> ...
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

if (isMainThread) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { a: { type: 'string' }, b: { type: 'string' }, gens: { type: 'string', default: '40' }, seed: { type: 'string', default: '7' }, islands: { type: 'string', default: '24' } } })
  const run = (dir, file) => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { dir: resolve(dir), file, gens: Number(values.gens), seed: Number(values.seed), islands: Number(values.islands) } })
    w.on('message', done)
    w.on('error', fail)
  })
  let failures = 0
  for (const file of positionals) {
    const a = await run(values.a, file)
    const b = await run(values.b, file)
    const same = a.digest === b.digest
    if (!same) failures++
    console.log(`${same ? 'same' : 'DIFF'} ${file.split(/[\\/]/).pop()}: construct ${a.constructMs.toFixed(0)} → ${b.constructMs.toFixed(0)} ms, ${values.gens} gens ${a.searchMs.toFixed(0)} → ${b.searchMs.toFixed(0)} ms (${((a.searchMs / b.searchMs - 1) * 100).toFixed(1)}% faster), one more step ${a.reportMs.toFixed(1)} → ${b.reportMs.toFixed(1)} ms`)
  }
  process.exit(failures ? 1 : 0)
} else {
  const { dir, file, gens, seed, islands } = workerData
  const mod = await import(pathToFileURL(join(dir, 'dofus_forge_optimizer.js')).href)
  mod.initSync({ module: new WebAssembly.Module(readFileSync(join(dir, 'dofus_forge_optimizer_bg.wasm'))) })
  const input = JSON.parse(readFileSync(file, 'utf8'))
  const text = JSON.stringify({ config: { ...input.config, islands }, items: input.items, sets: input.sets, base: input.base })
  mod.reserve_memory?.(24 * 2 ** 20 + 2.2 * text.length)
  const e = JSON.parse(text)
  let t = performance.now()
  const forge = new mod.WasmForge(e.config, e.items, e.sets, e.base, seed)
  const constructMs = performance.now() - t
  t = performance.now()
  let report
  for (let g = 0; g < gens; g++) report = forge.step(0)
  const searchMs = performance.now() - t
  t = performance.now()
  for (let i = 0; i < 5; i++) report = forge.step(-1e9)
  const reportMs = (performance.now() - t) / 5
  // step(-1e9) still runs one generation each: compare after them too.
  // Object keys in sorted order: a HashMap's order in WASM depends on how
  // many maps were created before it, not on what it holds.
  const canonical = v => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, canonical(v[k])])) : v
  const digest = JSON.stringify(canonical(report))
  parentPort.postMessage({ digest, constructMs, searchMs, reportMs })
}
