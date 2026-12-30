// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup, act, fireEvent, screen } from '@testing-library/react'
import { createRef } from 'react'
import '@/test/i18n.ts'
import type { CreatureStageHandle } from '../CreatureStage.tsx'

const draws = vi.hoisted(() => ({ count: 0, instances: [] as number[], lost: false }))
const net = vi.hoisted(() => ({ down: false }))
vi.mock('@/lib/character/renderer.ts', () => ({
  CharacterRenderer: class {
    get lost() { return draws.lost }
    render([entity]: { frame: unknown[] }[]) { draws.count++; draws.instances.push(entity.frame.length) }
    measure() { return [0, 0, 10, 10] }
    dispose() {}
  },
}))
vi.mock('@/lib/character/assets.ts', () => ({
  loadLooks: async () => ({ 8: { female: { body: 1, head: 2, colors: [], scale: 100, skins: [] } } }),
  loadSkin: async () => ({}),
  loadBone: async () => ({ fps: 30, nodes: [], anims: { AnimStatiqueExplo0_1: {}, AnimStatiqueExplo0_2: {} } }),
  loadAnimation: async (_bone: string, anim: string) => {
    if (net.down) throw new Error('offline')
    if (anim === 'AnimStatiqueExplo0_1') return { frames: [[], [], [], []] }
    return { frames: [[1, 2], [1, 2]] }
  },
}))
vi.mock('@/lib/character/dress.ts', () => ({
  companionProps: () => ({}), loadCompanionLook: async () => null, loadWorn: async () => [],
}))
vi.mock('@/lib/character/slots.ts', () => ({ hiddenParts: () => [] }))

const { CharacterStage } = await import('../CharacterStage.tsx')
const { CreatureStage } = await import('../CreatureStage.tsx')

let seen: IntersectionObserverCallback | null = null
let frames: FrameRequestCallback[] = []
let clock = 0
let reduced = false
const step = (ms: number) => {
  clock += ms
  const run = frames
  frames = []
  run.forEach(f => f(clock))
}

beforeEach(() => {
  draws.count = 0
  draws.instances = []
  draws.lost = false
  net.down = false
  reduced = false
  frames = []
  clock = performance.now()
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: IntersectionObserverCallback) { seen = cb }
    observe() {}
    disconnect() {}
  })
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { frames.push(f); return frames.length })
  vi.stubGlobal('cancelAnimationFrame', () => {})
  vi.stubGlobal('matchMedia', () => ({ matches: reduced, addEventListener() {}, removeEventListener() {} }))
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

const settle = () => act(async () => { for (let i = 0; i < 20; i++) await Promise.resolve() })

describe('CharacterStage when something goes wrong', () => {
  it('keeps the current pose, and the button still works later, when a turn cannot load', async () => {
    const onError = vi.fn()
    render(<CharacterStage breed={8} gender="female" width={200} height={240} onError={onError} />)
    await settle()
    net.down = true
    fireEvent.click(screen.getByLabelText('character_rotate_right'))
    await settle()
    expect(onError).not.toHaveBeenCalled()
    net.down = false
    await settle()
    step(40)
    expect(draws.instances.at(-1)).toBe(0)
    fireEvent.click(screen.getByLabelText('character_rotate_right'))
    await settle()
    step(40)
    expect(draws.instances.at(-1)).toBe(2)
  })

  it('still gives up when the first pose cannot load', async () => {
    net.down = true
    const onError = vi.fn()
    render(<CharacterStage breed={8} gender="female" width={200} height={240} onError={onError} />)
    await settle()
    expect(onError).toHaveBeenCalled()
  })

  it('repaints at the new size and pixel density with reduced motion', async () => {
    reduced = true
    const { rerender } = render(<CharacterStage breed={8} gender="female" width={240} height={330} />)
    await settle()
    step(40); step(40)
    expect(draws.count).toBe(1)
    rerender(<CharacterStage breed={8} gender="female" width={150} height={236} />)
    step(40); step(40)
    expect(draws.count).toBe(2)
    vi.stubGlobal('devicePixelRatio', 3)
    step(40); step(40)
    expect(draws.count).toBe(3)
  })

  it.each(['character', 'creature'])('repaints the %s once the browser gives the graphics back, or gives up', async kind => {
    const onError = vi.fn()
    render(kind === 'character'
      ? <CharacterStage breed={8} gender="female" width={200} height={240} onError={onError} />
      : <CreatureStage bone="1" width={150} height={160} onError={onError} />)
    await settle()
    step(1)
    const before = draws.count
    expect(before).toBeGreaterThan(0)
    draws.lost = true
    for (let i = 0; i < 30; i++) step(16)
    expect(draws.count).toBe(before)
    draws.lost = false
    step(0)
    expect(draws.count).toBe(before + 1)
    expect(onError).not.toHaveBeenCalled()
    draws.lost = true
    for (let i = 0; i < 400; i++) step(16)
    expect(onError).toHaveBeenCalledTimes(1)
  })
})

describe('CreatureStage', () => {
  it('has no empty frame when the click is newer than the frame time', async () => {
    const stage = createRef<CreatureStageHandle>()
    render(<CreatureStage ref={stage} bone="1" width={150} height={160} />)
    await settle()
    step(40)
    vi.spyOn(performance, 'now').mockReturnValue(clock + 45)
    stage.current!.hit()
    vi.mocked(performance.now).mockRestore()
    draws.instances = []
    step(40)
    expect(draws.instances).toEqual([2])
  })
})
