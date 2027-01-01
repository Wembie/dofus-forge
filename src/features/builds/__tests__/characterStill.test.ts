// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

const net = vi.hoisted(() => ({ broken: new Set<string>(), draws: [] as { worn: number; pet: boolean }[], lost: false }))
vi.mock('@/lib/character/renderer', () => ({
  CharacterRenderer: class {
    get lost() { return net.lost }
    measure() { return null }
    render([e]: { worn?: unknown[]; hooks?: object }[]) { net.draws.push({ worn: e.worn?.length ?? 0, pet: !!e.hooks }) }
    dispose() {}
  },
}))
vi.mock('@/lib/character/assets', () => {
  const file = async <T,>(name: string, value: T) => { if (net.broken.has(name)) throw new Error(name); return value }
  return {
    loadLooks: async () => ({ 8: { male: { body: 1, head: 2, colors: [] } } }),
    loadSkin: (id: number | string) => file(`skin${id}`, { skin: {}, image: {} }),
    loadBone: (id: string) => file(`bone${id}`, { fps: 30, nodes: [], anims: { AnimStatique_1: {}, AnimStatiqueExplo0_1: {} } }),
    loadAnimation: async () => ({ frames: [[]] }),
    loadGear: async () => ({ items: { 10: 100 }, rules: {} }),
    loadPets: async () => ({ 20: { bone: '200', scale: 100 } }),
    loadMounts: async () => ({}),
  }
})
vi.mock('@/lib/character/slots', () => ({ hiddenParts: () => new Set() }))

let characterStill: typeof import('../characterStill.ts').characterStill
let drawn: typeof import('../characterStill.ts').drawn
beforeEach(async () => {
  net.broken.clear(); net.draws = []; net.lost = false
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:,still')
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  vi.resetModules()
  ;({ characterStill, drawn } = await import('../characterStill.ts'))
})

describe('characterStill', () => {
  it.each([['hat', 'skin100'], ['pet', 'bone200']])('draws again a still whose %s failed to load, and only then keeps it', async (_, file) => {
    net.broken.add(file)
    expect((await characterStill(8, 'male', 20, [10])).url).toBe('data:,still')
    expect(drawn.size).toBe(0)
    net.broken.clear()
    await characterStill(8, 'male', 20, [10])
    await characterStill(8, 'male', 20, [10])
    expect(net.draws).toHaveLength(2)
    expect(net.draws[1]).toEqual({ worn: 1, pet: true })
    expect(drawn.size).toBe(1)
  })

  it('keeps a still whose pieces simply have no known look', async () => {
    await characterStill(8, 'male', 999, [888])
    await characterStill(8, 'male', 999, [888])
    expect(net.draws).toHaveLength(1)
  })

  it('does not keep the blank image of a lost graphics context', async () => {
    net.lost = true
    await expect(characterStill(8, 'male', 0)).rejects.toThrow()
    net.lost = false
    await characterStill(8, 'male', 0)
    expect(drawn.size).toBe(1)
  })
})
