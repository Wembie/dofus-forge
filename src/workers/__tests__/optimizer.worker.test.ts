import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import type { AppItem } from '@/data/loaders.ts'
import { makeDefaultConfig, toWireConfig } from '@/features/optimizer/forgeConfig.ts'
import { prepareDracoCatalog } from '@/features/optimizer/dracoCatalog.ts'

// The worker builds the engine URL from self.location.origin; a data: URL
// origin turns it into an inline fake engine (the rest of the URL lands in a
// trailing comment). Its init waits on a gate the test opens.
const ENGINE = `
export default () => globalThis.__forgeGate;
export const init_panic_hook = () => {};
export class WasmForge {
  constructor(...args) { (globalThis.__forgeArgs ??= []).push(args) }
  step() { return { generation: 0, evaluations: 0, bestScore: 0, results: [] } }
  temper() { return { generation: 1, evaluations: 0, bestScore: 0, results: [] } }
  stoke() {}
  emigrants() { return [] }
  inject() {}
  free() {}
}
//`

type FakeSelf = { postMessage: ReturnType<typeof vi.fn>; location: { origin: string }; onmessage: ((e: { data: unknown }) => void) | null }

beforeEach(() => { vi.resetModules() })
afterEach(() => {
  vi.unstubAllGlobals()
  delete (globalThis as Record<string, unknown>).__forgeGate
  delete (globalThis as Record<string, unknown>).__forgeArgs
})

describe('optimizer worker', () => {
  it("answers a 'finish' sent while 'init' is still loading the engine", async () => {
    let open!: () => void
    ;(globalThis as Record<string, unknown>).__forgeGate = new Promise<void>(r => { open = r })
    const fake: FakeSelf = {
      postMessage: vi.fn(),
      location:    { origin: `data:text/javascript,${encodeURIComponent(ENGINE)}` },
      onmessage:   null,
    }
    vi.stubGlobal('self', fake)
    await import('../optimizer.worker.ts')

    fake.onmessage!({ data: { type: 'init', config: {}, items: [], sets: [], base: {}, seed: 1 } })
    fake.onmessage!({ data: { type: 'finish', temperMs: 10 } })
    await new Promise(r => setTimeout(r, 20))
    open()

    await vi.waitFor(() => {
      expect(fake.postMessage.mock.calls.map(c => (c[0] as { type: string }).type)).toEqual(['ready', 'tempered'])
    })
  })

  it("answers a 'finish' that arrives before its catalog, so the page never waits on it", async () => {
    ;(globalThis as Record<string, unknown>).__forgeGate = Promise.resolve()
    const fake: FakeSelf = { postMessage: vi.fn(), location: { origin: `data:text/javascript,${encodeURIComponent(ENGINE)}` }, onmessage: null }
    vi.stubGlobal('self', fake)
    await import('../optimizer.worker.ts')
    fake.onmessage!({ data: { type: 'finish', temperMs: 10 } })
    await vi.waitFor(() => expect(fake.postMessage).toHaveBeenCalledWith({ type: 'tempered', report: { generation: 0, evaluations: 0, bestScore: 0, results: [] } }))
  })

  it('expands the Dracorune catalog once and the other Workers start from its copy, shared as a Blob', async () => {
    const CLOAK = { ankama_id: 50, name: 'Cloak', level: 200, type: 'Misc', slot: 'cape', set_id: null, image_url: null, effects: [{ stat: 'Earth Damage', min: 11, max: 15 }] } as AppItem
    const order = makeDefaultConfig()
    const config = toWireConfig({ ...order, stats: order.stats.map(r => r.stat === 'airDamage' ? { ...r, weight: 1 } : r) }, 1, 200, { required: [], banned: [] }, [], null)
    const base = { selectedClass: 'iop', level: 200, allocated: {}, scrolled: {}, equipped: {}, runes: {} } as never
    const expected = prepareDracoCatalog(config, [CLOAK], [], base, {})
    expect(expected.items.length).toBeGreaterThan(1)
    // No magesmithy on the piece, no converted copies of it.
    expect(prepareDracoCatalog(config, [{ ...CLOAK, enhanceable: false }], [], base, {}).items).toHaveLength(1)

    type Sent = { type: string; variants?: unknown; catalog?: Blob; done?: number; total?: number }
    const run = async (data: unknown) => {
      vi.resetModules()
      ;(globalThis as Record<string, unknown>).__forgeGate = Promise.resolve()
      ;(globalThis as Record<string, unknown>).__forgeArgs = []
      const fake: FakeSelf = { postMessage: vi.fn(), location: { origin: `data:text/javascript,${encodeURIComponent(ENGINE)}` }, onmessage: null }
      vi.stubGlobal('self', fake)
      await import('../optimizer.worker.ts')
      fake.onmessage!({ data })
      await vi.waitFor(() => expect(fake.postMessage.mock.calls.some(c => (c[0] as Sent).type === 'ready')).toBe(true))
      const [engineConfig, items, sets, engineBase] = ((globalThis as Record<string, unknown>).__forgeArgs as unknown[][])[0]
      return { engineConfig, items, sets, engineBase, sent: fake.postMessage.mock.calls.map(c => c[0] as Sent) }
    }

    const first = await run({ type: 'init', config, items: [CLOAK], sets: [], base, seed: 1, draco: { applied: {} } })
    expect(first.items).toEqual(expected.items)
    expect(first.engineConfig).toEqual(expected.config)
    expect(first.engineBase).toEqual(expected.base)
    expect(first.sent.map(m => m.type)).toEqual(['progress', 'progress', 'prepared', 'ready'])
    expect(first.sent[1].done).toBe(1)
    expect(first.sent[1].total).toBe(1)
    const prepared = first.sent.find(m => m.type === 'prepared')!
    expect(prepared.variants).toEqual(expected.variants)
    // Passed by reference to the page and the other Workers, never copied as a string.
    expect(prepared.catalog).toBeInstanceOf(Blob)
    // Same catalog in every Worker: migrants and the page's id map stay valid.
    const other = await run({ type: 'init', prepared: prepared.catalog, seed: 2 })
    expect(other.items).toEqual(expected.items)
    expect(other.engineConfig).toEqual(expected.config)
    expect(other.sets).toEqual(expected.sets)
    expect(other.engineBase).toEqual(expected.base)
    expect(other.sent).toEqual([{ type: 'ready' }])
    // A pick made on the anvil reuses the catalog with the new pins and vetoes.
    const picked = await run({ type: 'init', prepared: prepared.catalog, seed: 3, picks: { requiredItems: [7], bannedItems: [CLOAK.ankama_id] } })
    expect(picked.items).toEqual(expected.items) // a vetoed item stays expanded: the engine drops it
    expect(picked.engineConfig).toEqual({ ...expected.config, requiredItems: [7], bannedItems: [CLOAK.ankama_id] })
  })

  it('reserves the engine memory in one go before building the engine, sized from the catalog', async () => {
    const engine = ENGINE.replace('export class WasmForge {\n  constructor(...args) {', 'export const reserve_memory = bytes => (globalThis.__forgeCalls ??= []).push(bytes);\nexport class WasmForge {\n  constructor(...args) { (globalThis.__forgeCalls ??= []).push(\'engine\');')
    expect(engine).toContain('reserve_memory')
    ;(globalThis as Record<string, unknown>).__forgeGate = Promise.resolve()
    const fake: FakeSelf = { postMessage: vi.fn(), location: { origin: `data:text/javascript,${encodeURIComponent(engine)}` }, onmessage: null }
    vi.stubGlobal('self', fake)
    await import('../optimizer.worker.ts')
    const prepared = JSON.stringify({ config: {}, items: [{ ankama_id: 1 }], sets: [], base: {} })
    fake.onmessage!({ data: { type: 'init', prepared, seed: 1 } })
    await vi.waitFor(() => expect(fake.postMessage).toHaveBeenCalledWith({ type: 'ready' }))
    expect((globalThis as Record<string, unknown>).__forgeCalls).toEqual([24 * 2 ** 20 + 2.2 * prepared.length, 'engine'])
    delete (globalThis as Record<string, unknown>).__forgeCalls
  })

  it('sizes the memory from a Blob catalog the same as from its text', async () => {
    const engine = ENGINE.replace('export class WasmForge {', 'export const reserve_memory = bytes => (globalThis.__forgeCalls ??= []).push(bytes);\nexport class WasmForge {')
    ;(globalThis as Record<string, unknown>).__forgeGate = Promise.resolve()
    const fake: FakeSelf = { postMessage: vi.fn(), location: { origin: `data:text/javascript,${encodeURIComponent(engine)}` }, onmessage: null }
    vi.stubGlobal('self', fake)
    await import('../optimizer.worker.ts')
    const text = JSON.stringify({ config: {}, items: [{ ankama_id: 1 }], sets: [], base: {} })
    fake.onmessage!({ data: { type: 'init', prepared: new Blob([text]), seed: 1 } })
    await vi.waitFor(() => expect(fake.postMessage).toHaveBeenCalledWith({ type: 'ready' }))
    expect((globalThis as Record<string, unknown>).__forgeCalls).toEqual([24 * 2 ** 20 + 2.2 * text.length])
    delete (globalThis as Record<string, unknown>).__forgeCalls
  })
})

describe('optimizer worker finish', () => {
  it("ends with the engine's finish (tempering plus the tidy pass) when it has one", async () => {
    const engine = ENGINE.replace('  temper() {', '  finish(ms) { return { generation: 2, evaluations: ms, bestScore: 0, results: [] } }\n  temper() {')
    ;(globalThis as Record<string, unknown>).__forgeGate = Promise.resolve()
    const fake: FakeSelf = { postMessage: vi.fn(), location: { origin: `data:text/javascript,${encodeURIComponent(engine)}` }, onmessage: null }
    vi.stubGlobal('self', fake)
    await import('../optimizer.worker.ts')
    fake.onmessage!({ data: { type: 'init', config: {}, items: [], sets: [], base: {}, seed: 1 } })
    fake.onmessage!({ data: { type: 'finish', temperMs: 3000 } })
    await vi.waitFor(() => expect(fake.postMessage).toHaveBeenCalledWith({ type: 'tempered', report: { generation: 2, evaluations: 3000, bestScore: 0, results: [] } }))
  })
})

describe('optimizer worker startup', () => {
  it('starts loading the engine as soon as it exists, before any order arrives', async () => {
    const engine = ENGINE.replace('export default () => globalThis.__forgeGate;', 'export default () => { globalThis.__forgeLoads = (globalThis.__forgeLoads ?? 0) + 1; return globalThis.__forgeGate; };')
    ;(globalThis as Record<string, unknown>).__forgeGate = Promise.resolve()
    const fake: FakeSelf = { postMessage: vi.fn(), location: { origin: `data:text/javascript,${encodeURIComponent(engine)}` }, onmessage: null }
    vi.stubGlobal('self', fake)
    await import('../optimizer.worker.ts')
    await vi.waitFor(() => expect((globalThis as Record<string, unknown>).__forgeLoads).toBe(1))
    fake.onmessage!({ data: { type: 'init', config: {}, items: [], sets: [], base: {}, seed: 1 } })
    await vi.waitFor(() => expect(fake.postMessage).toHaveBeenCalledWith({ type: 'ready' }))
    expect((globalThis as Record<string, unknown>).__forgeLoads).toBe(1)
    delete (globalThis as Record<string, unknown>).__forgeLoads
  })
})
