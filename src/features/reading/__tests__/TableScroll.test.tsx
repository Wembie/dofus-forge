// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { TableScroll } from '../TableScroll.tsx'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

function size(scrollWidth: number, clientWidth: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(clientWidth)
}

describe('TableScroll', () => {
  it('is a named region that keyboard users can focus while the table overflows', () => {
    size(371, 358)
    render(<TableScroll label="Transcendence"><table><tbody><tr><td>x</td></tr></tbody></table></TableScroll>)
    const region = screen.getByRole('region', { name: 'Transcendence' })
    expect(region.className).toBe('rd-table-scroll')
    expect(region.getAttribute('tabindex')).toBe('0')
  })

  it('adds no extra Tab stop when the table fits', () => {
    size(300, 358)
    render(<TableScroll label="Exo"><table><tbody><tr><td>x</td></tr></tbody></table></TableScroll>)
    expect(screen.getByRole('region', { name: 'Exo' }).hasAttribute('tabindex')).toBe(false)
  })
})
