// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { flushSync } from 'react-dom'
import { Search } from 'lucide-react'
import '@/test/i18n.ts'
import { Modal } from '@/ui/Modal.tsx'
import { CommandPalette, openCommandPalette } from '../CommandPalette.tsx'

const ran = vi.fn()
const scrolled: string[] = []
const commands = Array.from({ length: 21 }, (_, i) => ({
  key: `c${i}`, label: `Command ${i}`, Icon: Search, onRun: () => ran(`c${i}`),
}))
// A browser runs microtasks between the listeners of one key press, so React
// has already committed a root listener's update when document's listeners run.
const commit = () => flushSync(() => {})

beforeEach(() => {
  document.documentElement.addEventListener('keydown', commit)
  Object.defineProperty(Element.prototype, 'scrollIntoView', {
    configurable: true, value(this: Element) { scrolled.push(this.textContent ?? '') },
  })
})
afterEach(() => {
  cleanup()
  ran.mockClear()
  scrolled.length = 0
  document.documentElement.removeEventListener('keydown', commit)
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
})

async function open() {
  act(() => openCommandPalette())
  await act(async () => { await new Promise(r => requestAnimationFrame(() => r(null))) })
  return screen.getByLabelText('command_palette_placeholder')
}
const palette = () => screen.queryByRole('dialog', { name: 'command_palette_title' })

describe('CommandPalette', () => {
  it('closes alone on Escape, keeping the window below open', async () => {
    const onClose = vi.fn()
    render(<><Modal open onClose={onClose} title="Forge"><button>light</button></Modal><CommandPalette commands={commands} /></>)
    const input = await open()
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(palette()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes on Escape when the focus is no longer in its field', async () => {
    render(<CommandPalette commands={commands} />)
    const input = await open()
    act(() => input.blur())
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(palette()).toBeNull()
  })

  it('keeps Tab in the field, so Enter always runs the highlighted command', async () => {
    render(<CommandPalette commands={commands} />)
    const input = await open()
    expect(screen.getAllByRole('option').every(o => o.tabIndex === -1)).toBe(true)
    expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(false)
    expect(document.activeElement).toBe(input)
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(ran.mock.calls).toEqual([['c1']])
  })

  it('scrolls the arrow selection into view and announces it', async () => {
    render(<CommandPalette commands={commands} />)
    const input = await open()
    for (let i = 0; i < 20; i++) fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(scrolled.at(-1)).toBe('Command 20')
    const selected = screen.getByRole('option', { selected: true })
    expect(selected.textContent).toBe('Command 20')
    expect(input.getAttribute('aria-activedescendant')).toBe(selected.id)
    expect(input.getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id)
  })

  it('shows the first match when typing after scrolling down', async () => {
    render(<CommandPalette commands={commands} />)
    const input = await open()
    const scroller = screen.getByRole('listbox').parentElement!
    scroller.scrollTop = 300
    fireEvent.change(input, { target: { value: 'command' } })
    expect(scroller.scrollTop).toBe(0)
  })

  it('has no selection to announce when nothing matches', async () => {
    render(<CommandPalette commands={commands} />)
    const input = await open()
    fireEvent.change(input, { target: { value: 'zzz' } })
    fireEvent.keyDown(input, { key: 'ArrowDown' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(input.hasAttribute('aria-activedescendant')).toBe(false)
    expect(ran).not.toHaveBeenCalled()
  })
})
