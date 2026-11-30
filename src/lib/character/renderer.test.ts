import { describe, expect, it, vi } from 'vitest'
import { CharacterRenderer, type Entity } from './renderer'

const scene = (frame: number): Entity[] => [
  { frame: [], nodes: [], skins: [], x: frame, y: 0, scale: 1, mirror: false },
]

describe('animation framing', () => {
  it('includes wings extending past the first pose without combining every frame into one mesh', () => {
    const renderer = Object.create(CharacterRenderer.prototype) as CharacterRenderer
    const poses: ([number, number, number, number] | null)[] = [
      [-20, 0, 40, 180], null, [-100, -4, 160, 210], [-112, -8, 180, 230],
    ]
    const measure = vi.spyOn(renderer, 'measure').mockImplementation(entities => poses[entities[0].x])
    expect(renderer.measureAnimation(scene, poses.length)).toEqual([-112, -8, 180, 230])
    expect(measure).toHaveBeenCalledTimes(4)
    expect(measure.mock.calls.every(([entities]) => entities.length === 1)).toBe(true)
  })

  it('returns no bounds until there is drawable geometry', () => {
    const renderer = Object.create(CharacterRenderer.prototype) as CharacterRenderer
    vi.spyOn(renderer, 'measure').mockReturnValue(null)
    expect(renderer.measureAnimation(scene, 0)).toBeNull()
    expect(renderer.measureAnimation(scene, 3)).toBeNull()
  })
})
