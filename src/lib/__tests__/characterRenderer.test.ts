// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { CharacterRenderer, type Entity, type Layer } from '../character/renderer.ts'

/** A WebGL context that only counts what is asked of it. */
function fakeCanvas() {
  const calls: Record<string, number> = {}
  const state = { lost: false }
  const gl = new Proxy({}, {
    get: (_, name: string) => name === 'isContextLost' ? () => state.lost : /^[A-Z_0-9]+$/.test(name) ? 1 : () => { calls[name] = (calls[name] ?? 0) + 1; return {} },
  })
  const canvas = document.createElement('canvas')
  vi.spyOn(canvas, 'getContext').mockReturnValue(gl as never)
  Object.defineProperties(canvas, { clientWidth: { value: 100 }, clientHeight: { value: 100 } })
  return { canvas, calls, state }
}

const skin = {
  parts: { body: { d: [[null, 0, 1, 0, 0, 1, 0, 0]], c: [[0, 3, 0, 3]] } },
  vertices: new Float32Array(12), tints: new Uint8Array(3), indices: new Uint16Array([0, 1, 2]),
} as unknown as Layer['skin']
const figure: Entity = {
  frame: [{ node: 0xffff, graphic: 0, m: new Float32Array([1, 0, 0, 0, 1, 0]), color: [1, 1, 1, 1], add: [0, 0, 0, 0] }] as unknown as Entity['frame'],
  nodes: [], skins: [], own: { layer: { skin, image: {} as TexImageSource }, names: ['body'] }, x: 0, y: 0, scale: 1, mirror: false,
}

describe('CharacterRenderer when the browser drops the graphics context', () => {
  it('asks for it back and rebuilds the program and the textures', () => {
    const { canvas, calls } = fakeCanvas()
    const renderer = new CharacterRenderer(canvas)
    const draw = () => renderer.render([figure], [0, 0, 10, 10])
    draw(); draw()
    expect(calls).toMatchObject({ createProgram: 1, createTexture: 1, drawElements: 2 })

    const lost = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(lost)
    expect(lost.defaultPrevented).toBe(true)
    expect(renderer.lost).toBe(true)

    canvas.dispatchEvent(new Event('webglcontextrestored'))
    expect(renderer.lost).toBe(false)
    draw()
    expect(calls).toMatchObject({ createProgram: 2, createTexture: 2, drawElements: 3 })
  })

  it('knows the graphics are gone before the browser announces it', () => {
    const { canvas, state } = fakeCanvas()
    const renderer = new CharacterRenderer(canvas)
    expect(renderer.lost).toBe(false)
    state.lost = true
    expect(renderer.lost).toBe(true)
  })

  it('stops listening once disposed', () => {
    const { canvas } = fakeCanvas()
    new CharacterRenderer(canvas).dispose()
    const lost = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(lost)
    expect(lost.defaultPrevented).toBe(false)
  })
})
