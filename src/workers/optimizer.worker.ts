/// <reference lib="webworker" />
import type { OptimizerBuildBase, ForgeReport } from '@/features/optimizer/types.ts'
import type { AppItem, AppSet } from '@/data/loaders.ts'
import type { SlotId } from '@/store/buildStore.ts'
import type { DracoruneMap } from '@/engine/dracorunes.ts'
import { prepareDracoCatalog } from '@/features/optimizer/dracoCatalog.ts'

// One share of a forging run. The Rust side keeps the whole search state
// between calls; this Worker drives it in short steps from a setTimeout loop
// so 'finish' and migrant messages land between generations.
type Equipped = Partial<Record<SlotId, number>>

type IncomingMessage =
  | { type: 'init'; config: unknown; items: AppItem[]; sets: AppSet[]; base: OptimizerBuildBase; seed: number; seedBuilds?: Equipped[]; draco?: Draco }
  | { type: 'stoke' }
  | { type: 'run' }
  | { type: 'finish'; temperMs: number }
  | { type: 'cross'; part: number; parts: number }
  | { type: 'inject'; builds: Equipped[] }

// Dofus 3.8 Dracorunas: each Worker expands the catalog itself, off the page's
// thread. prepareDracoCatalog is deterministic, so every Worker numbers the
// synthetic items alike and migrants keep meaning the same piece; the one
// asked for it sends the id map back so the page can name the real items.
type Draco = { applied: DracoruneMap; sendVariants: boolean }

type WasmForge = {
  step:      (budgetMs: number) => ForgeReport
  temper:    (budgetMs: number) => ForgeReport
  finish:    (budgetMs: number) => string
  cross:     (part: number, parts: number) => ForgeReport
  stoke:     () => void
  emigrants: () => Equipped[]
  inject:    (builds: unknown) => void
  free:      () => void
}

type WasmModule = {
  default:         (init?: { module_or_path: string }) => Promise<unknown>
  init_panic_hook: () => void
  WasmForge:       new (config: unknown, items: unknown, sets: unknown, base: unknown, seed: number) => WasmForge
}

const STEP_BUDGET_MS = 150
// Must match MIGRATION_EVERY in rust-optimizer/src/forge.rs.
const MIGRATION_EVERY = 41
// A short tempering pass every this many generations feeds polished pieces
// back into the population while the forge keeps running.
const HAMMER_EVERY = 30
const HAMMER_MS = 250

let wasmModule: WasmModule | null | undefined // undefined = not attempted yet, null = failed
let forge: WasmForge | null = null
let running = false
let lastMigration = 0
let lastHammer = 0

async function loadWasm(): Promise<WasmModule | null> {
  if (wasmModule !== undefined) return wasmModule
  try {
    const root = `${self.location.origin}${import.meta.env.BASE_URL}wasm/`
    const mod = await import(/* @vite-ignore */ `${root}dofus_forge_optimizer.js`) as WasmModule
    await mod.default({ module_or_path: `${root}dofus_forge_optimizer_bg.wasm` })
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

// One message at a time: a 'finish' that lands while 'init' is still loading
// the engine must wait for the forge, or it would never be answered.
let pending: Promise<void> = Promise.resolve()
self.onmessage = (e: MessageEvent) => {
  pending = pending.then(() => handleMessage(e.data as IncomingMessage)).catch(fail)
}

async function handleMessage(msg: IncomingMessage) {
  if (msg.type === 'init') {
    running = false
    lastMigration = 0
    lastHammer = 0
    const wasm = await loadWasm()
    if (!wasm) {
      self.postMessage({ type: 'error', message: 'wasm-unavailable' })
      return
    }
    try {
      forge?.free()
      const draco = msg.draco ? prepareDracoCatalog(msg.config as Parameters<typeof prepareDracoCatalog>[0], msg.items, msg.sets, msg.base, msg.draco.applied) : null
      forge = new wasm.WasmForge(draco?.config ?? msg.config, draco?.items ?? msg.items, draco?.sets ?? msg.sets, draco?.base ?? msg.base, msg.seed)
      if (msg.seedBuilds?.length) forge.inject(msg.seedBuilds)
      self.postMessage({ type: 'ready', ...(draco && msg.draco?.sendVariants ? { variants: draco.variants } : {}) })
    } catch (err) {
      forge = null
      fail(err)
    }
    return
  }
  if (msg.type === 'run') {
    if (!forge || running) return
    running = true
    loop()
    return
  }
  if (msg.type === 'finish') {
    running = false
    if (!forge) return
    try {
      self.postMessage({ type: 'polished', key: forge.finish(msg.temperMs) })
    } catch (err) {
      fail(err)
    }
    return
  }
  if (msg.type === 'cross') {
    if (!forge) return
    try {
      self.postMessage({ type: 'tempered', report: forge.cross(msg.part, msg.parts) })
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
