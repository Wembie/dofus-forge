// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, act } from '@testing-library/react'
import '@/test/i18n.ts'

const draws = vi.hoisted(() => ({ count: 0 }))
vi.mock('@/lib/character/renderer.ts', () => ({
  CharacterRenderer: class {
    render() { draws.count++ }
    measure() { return null }
    dispose() {}
  },
}))
vi.mock('@/lib/character/assets.ts', () => ({
  loadLooks: async () => ({ 8: { female: { body: 1, head: 2, colors: [], scale: 100, skins: [] } } }),
  loadSkin: async () => ({}),
  loadBone: async () => ({ fps: 30, nodes: [], anims: { AnimStatiqueExplo0_1: {} } }),
  loadAnimation: async () => ({ frames: [[], [], [], []] }),
}))
vi.mock('@/lib/character/dress.ts', () => ({
  companionProps: () => ({}), loadCompanionLook: async () => null, loadWorn: async () => [],
}))
vi.mock('@/lib/character/slots.ts', () => ({ hiddenParts: () => [] }))

const { CharacterStage } = await import('../CharacterStage.tsx')

let seen: IntersectionObserverCallback | null = null
let frames: FrameRequestCallback[] = []
let clock = 0
const step = (ms: number) => {
  clock += ms
  const run = frames
  frames = []
  run.forEach(f => f(clock))
}

beforeEach(() => {
  draws.count = 0
  frames = []
  clock = performance.now()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: IntersectionObserverCallback) { seen = cb }
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { frames.push(f); return frames.length })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const visible = (on: boolean) => act(() => seen!([{ isIntersecting: on } as IntersectionObserverEntry], {} as IntersectionObserver))

describe('CharacterStage off screen', () => {
  it('stops drawing while hidden and repaints once back in view', async () => {
    render(<CharacterStage breed={8} gender="female" width={200} height={240} />)
    // Let the look and the figure load.
    await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve() })
    step(40); step(40)
    expect(draws.count).toBeGreaterThan(0)

    visible(false)
    const hidden = draws.count
    for (let i = 0; i < 20; i++) step(40)
    expect(draws.count).toBe(hidden)

    visible(true)
    step(1)
    expect(draws.count).toBe(hidden + 1)
  })
})
