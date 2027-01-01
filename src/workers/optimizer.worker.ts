/// <reference lib="webworker" />
import type { OptimizerBuildBase, ForgeReport } from '@/features/optimizer/types.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { SlotId } from '@/store/buildStore.ts'
import type { DracoruneMap } from '@/engine/dracorunes.ts'
import { prepareDracoCatalog, type DracoruneKind } from '@/features/optimizer/dracoCatalog.ts'

// One share of a forging run. The Rust side keeps the whole search state
// between calls; this Worker drives it in short steps from a setTimeout loop
// so 'finish' and migrant messages land between generations.
type Equipped = Partial<Record<SlotId, number>>

type IncomingMessage =
  | { type: 'init'; config: unknown; items: AppItem[]; sets: AppSet[]; base: OptimizerBuildBase; seed: number; seedBuilds?: Equipped[]; draco?: Draco; role?: Role }
  | { type: 'init'; prepared: Blob | string; seed: number; seedBuilds?: Equipped[]; picks?: Picks; role?: Role }
  | { type: 'stoke' }
  | { type: 'run' }
  | { type: 'finish'; temperMs: number }
  | { type: 'inject'; builds: Equipped[] }

// Dofus 3.8 Dracorunas: one Worker expands the catalog, off the page's
// thread, reporting how far it got. It sends the result back once, as JSON
// (a string crosses to the page and on to the other Workers as one copy,
// parsed there in parallel) with the id map that names the real items; the
// other Workers start from that same catalog, so migrants keep meaning the
// same piece everywhere.
// `kinds`: the Dracorune families the order searches (every one when left out).
type Draco = { applied: DracoruneMap; kinds?: DracoruneKind[] }
// The order's pins and vetoes, laid over a prepared catalog's config: the
// catalog is the same for any picks (the engine drops vetoed items itself).
type Picks = { requiredItems: number[]; bannedItems: number[] }
type Prepared = { config: unknown; items: unknown; sets: unknown; base: unknown }
// Turbo: one more Worker that searches nothing itself. It polishes copies
// of the best builds the others report ('inject') with tempering passes and
// reports what it finds; nothing goes back to the search, which runs exactly
// as without it.
type Role = 'search' | 'polish'
const PROGRESS_MS = 100

type WasmForge = {
  step:      (budgetMs: number) => ForgeReport
  temper:    (budgetMs: number) => ForgeReport
  // The last tempering plus the tidy pass (pieces with maluses on stats the
  // order ignores give way to cleaner ones at the same score or better).
  finish?:   (temperMs: number) => ForgeReport
  stoke:     () => void
  emigrants: () => Equipped[]
  inject:    (builds: unknown) => void
  free:      () => void
}

type WasmModule = {
  default:         (init?: { module_or_path: string }) => Promise<unknown>
  init_panic_hook: () => void
  reserve_memory?: (bytes: number) => void
  WasmForge:       new (config: unknown, items: unknown, sets: unknown, base: unknown, seed: number) => WasmForge
}

const STEP_BUDGET_MS = 150
// Engine memory for a catalog of this many JSON bytes, reserved before the
// engine is built (see reserve_memory in rust-optimizer/src/lib.rs). An
// unforged item takes about 830 bytes of JSON.
const ENGINE_BASE_BYTES = 24 * 2 ** 20
const ENGINE_BYTES_PER_JSON_BYTE = 2.2
const PLAIN_ITEM_JSON_BYTES = 900
// Must match MIGRATION_EVERY in rust-optimizer/src/forge.rs.
const MIGRATION_EVERY = 41
// A short tempering pass every this many generations feeds polished pieces
// back into the population while the forge keeps running.
const HAMMER_EVERY = 30
const HAMMER_MS = 250
// The polisher's tempering pass between two reports.
const POLISH_MS = 250

let wasmModule: WasmModule | null | undefined // undefined = not attempted yet, null = failed
let forge: WasmForge | null = null
let running = false
let lastMigration = 0
let lastHammer = 0
let role: Role = 'search'

// A module using one SIMD128 instruction: engines that validate it (Chrome
// 91+, Firefox 89+, Safari 16.4+) run the SIMD build of the engine, which
// finds the same builds a few % faster. Both builds share one JS glue.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])

function supportsSimd(): boolean {
  try {
    return WebAssembly.validate(SIMD_PROBE)
  } catch {
    return false
  }
}

async function loadWasm(): Promise<WasmModule | null> {
  if (wasmModule !== undefined) return wasmModule
  try {
    const root = `${self.location.origin}${import.meta.env.BASE_URL}wasm/`
    const mod = await import(/* @vite-ignore */ `${root}dofus_forge_optimizer.js`) as WasmModule
    let loaded = false
    if (supportsSimd()) {
      try {
        await mod.default({ module_or_path: `${root}dofus_forge_optimizer_simd_bg.wasm` })
        loaded = true
      } catch (err) {
        console.warn('[optimizer.worker] SIMD engine failed to load, using the plain one:', err)
      }
    }
    if (!loaded) await mod.default({ module_or_path: `${root}dofus_forge_optimizer_bg.wasm` })
    mod.init_panic_hook()
    wasmModule = mod
  } catch (err) {
    console.error('[optimizer.worker] WASM engine failed to load:', err)
    wasmModule = null
  }
  return wasmModule
}

function fail(err: unknown) {
  console.error('[optimizer.worker] forge failed:', err)
  running = false
  self.postMessage({ type: 'error', message: 'wasm-run-failed' })
}

function loop() {
  if (!running || !forge) return
  try {
    let report = forge.step(STEP_BUDGET_MS)
    if (report.generation - lastHammer >= HAMMER_EVERY) {
      lastHammer = report.generation
      report = forge.temper(HAMMER_MS)
    }
    const wave = Math.floor(report.generation / MIGRATION_EVERY)
    let emigrants: Equipped[] | undefined
    if (wave > lastMigration) {
      lastMigration = wave
      emigrants = forge.emigrants()
    }
    self.postMessage({ type: 'report', report, emigrants })
  } catch (err) {
    fail(err)
    return
  }
  setTimeout(loop, 0)
}

function polishLoop() {
  if (!running || !forge) return
  try {
    self.postMessage({ type: 'report', report: forge.temper(POLISH_MS) })
  } catch (err) {
    fail(err)
    return
  }
  setTimeout(polishLoop, 0)
}

// One message at a time: a 'finish' that lands while 'init' is still loading
// the engine must wait for the forge, or it would never be answered.
let pending: Promise<void> = Promise.resolve()
// The engine starts loading as soon as the Worker exists: the others no
// longer wait for the first Worker's Dracorune catalog to fetch and compile it.
void loadWasm()
self.onmessage = (e: MessageEvent) => {
  pending = pending.then(() => handleMessage(e.data as IncomingMessage)).catch(fail)
}

async function handleMessage(msg: IncomingMessage) {
  if (msg.type === 'init') {
    running = false
    lastMigration = 0
    lastHammer = 0
    role = msg.role ?? 'search'
    try {
      forge?.free()
      forge = null
      let engine: Prepared
      let json: number
      if ('prepared' in msg) {
        const text = typeof msg.prepared === 'string' ? msg.prepared : await msg.prepared.text()
        engine = JSON.parse(text) as Prepared
        if (msg.picks) engine.config = { ...(engine.config as object), ...msg.picks }
        json = text.length
      } else if (msg.draco) {
        let last = -Infinity
        const draco = prepareDracoCatalog(msg.config as Parameters<typeof prepareDracoCatalog>[0], msg.items, msg.sets, msg.base, msg.draco.applied, msg.draco.kinds, (done, total) => {
          const now = performance.now()
          if (done < total && now - last < PROGRESS_MS) return
          last = now
          self.postMessage({ type: 'progress', done, total })
        })
        engine = { config: draco.config, items: draco.items, sets: draco.sets, base: draco.base }
        const text = JSON.stringify(engine)
        json = text.length
        // A Blob crosses to the page and on to the other Workers by reference:
        // a string of tens of MB is copied on the page's thread every time.
        self.postMessage({ type: 'prepared', catalog: new Blob([text], { type: 'application/json' }), variants: draco.variants })
      } else {
        engine = { config: msg.config, items: msg.items, sets: msg.sets, base: msg.base }
        json = msg.items.length * PLAIN_ITEM_JSON_BYTES
      }
      // Loading since the Worker started, alongside the expansion above.
      const wasm = await loadWasm()
      if (!wasm) {
        self.postMessage({ type: 'error', message: 'wasm-unavailable' })
        return
      }
      wasm.reserve_memory?.(ENGINE_BASE_BYTES + ENGINE_BYTES_PER_JSON_BYTE * json)
      forge = new wasm.WasmForge(engine.config, engine.items, engine.sets, engine.base, msg.seed)
      if (msg.seedBuilds?.length) forge.inject(msg.seedBuilds)
      self.postMessage({ type: 'ready' })
    } catch (err) {
      forge = null
      fail(err)
    }
    return
  }
  if (msg.type === 'run') {
    if (!forge || running) return
    running = true
    if (role === 'polish') polishLoop()
    else loop()
    return
  }
  if (msg.type === 'finish') {
    running = false
    // Still waiting for the first Worker's Dracorune catalog: nothing forged
    // here yet, but the page counts on every Worker answering.
    if (!forge) {
      self.postMessage({ type: 'tempered', report: { generation: 0, evaluations: 0, bestScore: 0, results: [] } })
      return
    }
    try {
      self.postMessage({ type: 'tempered', report: forge.finish ? forge.finish(msg.temperMs) : forge.temper(msg.temperMs) })
    } catch (err) {
      fail(err)
    }
    return
  }
  if (msg.type === 'stoke') {
    forge?.stoke()
    return
  }
  if (msg.type === 'inject') {
    forge?.inject(msg.builds)
  }
}
