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
  finish() { return 'k' }
  cross() { return { generation: 1, evaluations: 0, bestScore: 0, results: [] } }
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
    fake.onmessage!({ data: { type: 'cross', part: 0, parts: 1 } })
    await new Promise(r => setTimeout(r, 20))
    open()

    await vi.waitFor(() => {
      expect(fake.postMessage.mock.calls.map(c => (c[0] as { type: string }).type)).toEqual(['ready', 'polished', 'tempered'])
    })
  })

  it('expands the Dracorune catalog itself and only the asked Worker sends the id map back', async () => {
    const CLOAK = { ankama_id: 50, name: 'Cloak', level: 200, type: 'Misc', slot: 'cape', set_id: null, image_url: null, effects: [{ stat: 'Earth Damage', min: 11, max: 15 }] } as AppItem
    const order = makeDefaultConfig()
    const config = toWireConfig({ ...order, stats: order.stats.map(r => r.stat === 'airDamage' ? { ...r, weight: 1 } : r) }, 1, 200, { required: [], banned: [] }, [], null)
    const base = { selectedClass: 'iop', level: 200, allocated: {}, scrolled: {}, equipped: {}, runes: {} } as never
    const expected = prepareDracoCatalog(config, [CLOAK], [], base, {})
    expect(expected.items.length).toBeGreaterThan(1)

    const run = async (sendVariants: boolean) => {
      vi.resetModules()
      ;(globalThis as Record<string, unknown>).__forgeGate = Promise.resolve()
      ;(globalThis as Record<string, unknown>).__forgeArgs = []
      const fake: FakeSelf = { postMessage: vi.fn(), location: { origin: `data:text/javascript,${encodeURIComponent(ENGINE)}` }, onmessage: null }
      vi.stubGlobal('self', fake)
      await import('../optimizer.worker.ts')
      fake.onmessage!({ data: { type: 'init', config, items: [CLOAK], sets: [], base, seed: 1, draco: { applied: {}, sendVariants } } })
      await vi.waitFor(() => expect(fake.postMessage).toHaveBeenCalled())
      const [engineConfig, items, , engineBase] = ((globalThis as Record<string, unknown>).__forgeArgs as unknown[][])[0]
      return { engineConfig, items, engineBase, ready: fake.postMessage.mock.calls[0][0] as { type: string; variants?: unknown } }
    }

    const first = await run(true)
    expect(first.items).toEqual(expected.items)
    expect(first.engineConfig).toEqual(expected.config)
    expect(first.engineBase).toEqual(expected.base)
    expect(first.ready.type).toBe('ready')
    expect(first.ready.variants).toEqual(expected.variants)
    // Same ids in every Worker: migrants and the page's id map stay valid.
    const other = await run(false)
    expect(other.items).toEqual(expected.items)
    expect(other.ready).toEqual({ type: 'ready' })
  })
})
