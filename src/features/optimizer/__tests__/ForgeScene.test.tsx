// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { ForgeScene } from '../ForgeParts.tsx'

afterEach(cleanup)

function cycle(container: HTMLElement, animationName = 'forge-hammer') {
  fireEvent(container.querySelector('.forge-hammer')!, Object.assign(new Event('animationiteration', { bubbles: true }), { animationName }))
}

describe('ForgeScene quenched pieces', () => {
  const pieces = (n: number) => Array.from({ length: n }, (_, i) => ({ slot: `slot${i}`, image: `/item-${i}.png` }))
  const shown = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.forge-loot-piece')]

  it('brings the pieces out only while tempering', () => {
    const { container, rerender } = render(<ForgeScene heat={0.7} burst={0} tempering={false} pieces={pieces(3)} />)
    expect(shown(container)).toHaveLength(0)
    rerender(<ForgeScene heat={0.2} burst={0} tempering pieces={pieces(3)} />)
    expect(shown(container).map(p => p.querySelector('img')!.getAttribute('src'))).toEqual(['/item-0.png', '/item-1.png', '/item-2.png'])
    rerender(<ForgeScene heat={0.2} burst={0} tempering pieces={[]} />)
    expect(container.querySelector('.forge-loot')).toBeNull()
  })

  it('leaves out a piece whose image cannot load, until its retry does', () => {
    const { container } = render(<ForgeScene heat={0.2} burst={0} tempering pieces={pieces(2)} />)
    fireEvent.error(shown(container)[0].querySelector('img')!)
    expect(shown(container).map(p => p.style.display)).toEqual(['none', ''])
    fireEvent.load(shown(container)[0].querySelector('img')!)
    expect(shown(container).map(p => p.style.display)).toEqual(['', ''])
  })

  it.each([3, 16])('passes the polish along %i pieces without overlapping turns', n => {
    const { container } = render(<ForgeScene heat={0.2} burst={0} tempering pieces={pieces(n)} />)
    const loot = container.querySelector<HTMLElement>('.forge-loot')!
    const ms = (name: string) => parseFloat(loot.style.getPropertyValue(name))
    expect(ms('--polish-step') * n).toBeLessThanOrEqual(ms('--polish-cycle'))
    expect(shown(container).map(p => p.style.getPropertyValue('--loot-order'))).toEqual(pieces(n).map((_, i) => String(i)))
  })

  it.each([1, 8, 9, 15, 16])('keeps %i pieces apart and inside the scene', n => {
    const { container } = render(<ForgeScene heat={0.2} burst={0} tempering pieces={pieces(n)} />)
    const at = shown(container).map(p => ({ x: Math.round(parseFloat(p.style.left) * 240 / 100), y: Math.round(parseFloat(p.style.top) * 140 / 100) }))
    expect(at).toHaveLength(n)
    expect(at.every(p => p.x >= 12 && p.x <= 228 && p.y >= 12 && p.y <= 128)).toBe(true)
    at.forEach((a, i) => at.slice(i + 1).forEach(b => expect(Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))).toBeGreaterThanOrEqual(24)))
  })
})

describe('ForgeScene discovery feedback', () => {
  it('waits for the next strike cycle before showing a discovery and clears it afterwards', () => {
    const { container, rerender } = render(<ForgeScene heat={0.7} burst={0} tempering={false} />)
    rerender(<ForgeScene heat={0.7} burst={1} tempering={false} />)
    expect(container.querySelector('.is-discovery')).toBeNull()
    cycle(container)
    expect(container.querySelector('.is-discovery')).not.toBeNull()
    cycle(container)
    expect(container.querySelector('.is-discovery')).toBeNull()
  })

  it('coalesces discoveries between strikes and ignores other animation events', () => {
    const { container, rerender } = render(<ForgeScene heat={0.8} burst={0} tempering={false} />)
    rerender(<ForgeScene heat={0.5} burst={1} tempering={false} />)
    rerender(<ForgeScene heat={0.4} burst={4} tempering={false} />)
    cycle(container, 'forge-spark')
    expect(container.querySelector('.is-discovery')).toBeNull()
    cycle(container)
    expect(container.querySelector('.is-discovery')).not.toBeNull()
    cycle(container)
    expect(container.querySelector('.is-discovery')).toBeNull()
  })

  it('keeps the hammer and particles mounted when heat and discoveries change', () => {
    const { container, rerender } = render(<ForgeScene heat={1} burst={0} tempering={false} />)
    const hammer = container.querySelector('.forge-hammer')
    const sparks = [...container.querySelectorAll('.forge-spark')]
    rerender(<ForgeScene heat={0.1} burst={2} tempering={false} />)
    expect(container.querySelector('.forge-hammer')).toBe(hammer)
    container.querySelectorAll('.forge-spark').forEach((spark, index) => expect(spark).toBe(sparks[index]))
  })
})
