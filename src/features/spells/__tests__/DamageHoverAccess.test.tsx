// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import '@/test/i18n.ts'
import type { StatBlock } from '@/engine/types.ts'
import { resetBreakdownToggle } from '@/ui/useBreakdownToggle.ts'
import { DamageHover, DamageHoverGroup } from '../DamageHover.tsx'

afterEach(() => {
  cleanup()
  resetBreakdownToggle()
})

const stats = {
  strength: 0, intelligence: 820, chance: 0, agility: 0, power: 180,
  damage: 0, bestElemDamage: 0, critDamage: 174,
  earthDamage: 0, fireDamage: 104, waterDamage: 0, airDamage: 0, neutralDamage: 0,
} as StatBlock
const mods = { kindPct: 0, rangePct: 0 }

function Spell({ name = 'Flecha ardiente' }: { name?: string }) {
  return (
    <DamageHoverGroup label={name}>
      <article aria-label={name} data-dmg-group="">
        <DamageHover roll={[35, 35]} elem="fire" stats={stats} mods={mods} kind="spell">385</DamageHover>
        <DamageHover roll={[42, 42]} elem="fire" stats={stats} mods={mods} extraFlat={174} kind="spell" crit>729</DamageHover>
      </article>
    </DamageHoverGroup>
  )
}

const normal = () => screen.getByRole('button', { name: /Flecha ardiente · dmg_bd_title · elem_fire: 385/ })
const crit   = () => screen.getByRole('button', { name: /Flecha ardiente · dmg_bd_crit_title · elem_fire: 729/ })
const card   = () => screen.queryByRole('tooltip')

// Enter and Space on a native <button> dispatch click; jsdom has no default action, so the tests click.
function pressEnter(el: HTMLElement) {
  el.focus()
  fireEvent.keyDown(el, { key: 'Enter' })
  fireEvent.click(el)
}

describe('DamageHover without a mouse', () => {
  it('is a button named after the spell, the damage kind and the value', () => {
    render(<Spell />)
    expect(normal().tagName).toBe('BUTTON')
    expect(normal().getAttribute('type')).toBe('button')
    expect(normal().getAttribute('aria-expanded')).toBe('false')
    expect(crit()).toBeTruthy()
  })

  it('opens by keyboard with the same numbers as on hover, and Esc closes it keeping focus', () => {
    render(<Spell />)
    fireEvent.mouseEnter(normal())
    const hovered = card()!.textContent
    fireEvent.mouseLeave(normal())
    expect(card()).toBeNull()

    pressEnter(normal())
    expect(card()!.textContent).toBe(hovered)
    expect(normal().getAttribute('aria-expanded')).toBe('true')
    expect(normal().getAttribute('aria-describedby')).toBe(card()!.id)

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(card()).toBeNull()
    expect(document.activeElement).toBe(normal())
  })

  it('opens a critical hit by keyboard and toggles closed on a second press', () => {
    render(<Spell />)
    pressEnter(crit())
    expect(card()!.textContent).toContain('dmg_bd_crit_title')
    expect(card()!.textContent).toMatch(/dmg_bd_total\d/)
    pressEnter(crit())
    expect(card()).toBeNull()
  })

  it('keeps a tap open (mouseenter + click) and closes it on a tap elsewhere', () => {
    render(<><Spell /><p>elsewhere</p></>)
    fireEvent.mouseEnter(normal())
    fireEvent.click(normal())
    expect(card()).toBeTruthy()
    expect(card()!.className).toContain('is-pinned')
    fireEvent.pointerDown(card()!)
    expect(card()).toBeTruthy()
    fireEvent.pointerDown(screen.getByText('elsewhere'))
    expect(card()).toBeNull()
  })

  it('a pinned card survives the mouse leaving, so it can be read', () => {
    render(<Spell />)
    fireEvent.mouseEnter(normal())
    fireEvent.click(normal())
    fireEvent.mouseLeave(normal())
    expect(card()).toBeTruthy()
  })

  it('shows only one detail at a time', () => {
    render(<Spell />)
    pressEnter(normal())
    pressEnter(crit())
    expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    expect(card()!.textContent).toContain('dmg_bd_crit_title')
    expect(normal().getAttribute('aria-expanded')).toBe('false')
  })

  it('puts one tab stop per spell and moves between its values with the arrow keys', () => {
    render(<><Spell /><Spell name="Flecha mágica" /></>)
    const buttons = screen.getAllByTestId('damage-hover')
    expect(buttons.map(b => b.tabIndex)).toEqual([0, -1, 0, -1])
    buttons[0].focus()
    fireEvent.keyDown(buttons[0], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(buttons[1])
    fireEvent.keyDown(buttons[1], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(buttons[1])
    fireEvent.keyDown(buttons[1], { key: 'Home' })
    expect(document.activeElement).toBe(buttons[0])
  })

  it('stays in the tab order outside a spell group', () => {
    render(<DamageHover roll={[1, 2]} elem="fire" stats={stats} mods={mods} kind="spell">1–2</DamageHover>)
    expect(screen.getByTestId('damage-hover').tabIndex).toBe(0)
  })
})
