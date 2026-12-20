// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { ForgeScene } from '../ForgeParts.tsx'

afterEach(cleanup)

function cycle(container: HTMLElement, animationName = 'forge-hammer') {
  fireEvent(container.querySelector('.forge-hammer')!, Object.assign(new Event('animationiteration', { bubbles: true }), { animationName }))
}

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
