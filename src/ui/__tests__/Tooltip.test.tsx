// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { resetBreakdownToggle } from '../useBreakdownToggle.ts'
import { Tooltip } from '../Tooltip.tsx'

afterEach(() => {
  cleanup()
  resetBreakdownToggle()
})

function Stats() {
  return (
    <>
      <Tooltip label="Fuerza" content={<span>Own: 100 · 60 Power</span>}>160</Tooltip>
      <Tooltip label="Suerte" content={<span>Own: 20 · 60 Power</span>}>80</Tooltip>
      <a href="#next">next</a>
    </>
  )
}

const strength = () => screen.getByRole('button', { name: 'Fuerza: 160' })
const chance   = () => screen.getByRole('button', { name: 'Suerte: 80' })
const tip      = () => screen.queryByRole('tooltip')

describe('Tooltip', () => {
  it('still opens on hover and closes on leave', () => {
    render(<Stats />)
    fireEvent.mouseEnter(strength())
    expect(tip()!.textContent).toBe('Own: 100 · 60 Power')
    fireEvent.mouseLeave(strength())
    expect(tip()).toBeNull()
  })

  it('opens from the keyboard (button activation), closes on Esc and keeps focus on the value', () => {
    render(<Stats />)
    strength().focus()
    fireEvent.click(strength())
    expect(tip()!.textContent).toBe('Own: 100 · 60 Power')
    expect(strength().getAttribute('aria-expanded')).toBe('true')
    expect(strength().getAttribute('aria-describedby')).toBe(tip()!.id)
    fireEvent.keyDown(strength(), { key: 'Escape' })
    expect(tip()).toBeNull()
    expect(document.activeElement).toBe(strength())
  })

  it('Esc does not reach an enclosing modal handler while a detail is open', () => {
    let modalClosed = false
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') modalClosed = true }
    window.addEventListener('keydown', onKey)
    render(<Stats />)
    fireEvent.click(strength())
    fireEvent.keyDown(strength(), { key: 'Escape' })
    expect(modalClosed).toBe(false)
    fireEvent.keyDown(strength(), { key: 'Escape' })
    expect(modalClosed).toBe(true)
    window.removeEventListener('keydown', onKey)
  })

  it('a tap pins it; tapping elsewhere closes it; only one is open at a time', () => {
    render(<Stats />)
    fireEvent.mouseEnter(strength())
    fireEvent.click(strength())
    fireEvent.mouseLeave(strength())
    expect(tip()).toBeTruthy()
    fireEvent.click(chance())
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    expect(tip()!.textContent).toBe('Own: 20 · 60 Power')
    fireEvent.pointerDown(screen.getByText('next'))
    expect(tip()).toBeNull()
  })
})
