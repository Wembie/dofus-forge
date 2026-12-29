// @vitest-environment jsdom
// "N days online" depends on the visitor's clock, so it is set after mount; the
// prerendered HTML keeps the same line reserved so the footer does not shift.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { SiteFooter } from '../SiteFooter.tsx'

afterEach(cleanup)

describe('SiteFooter days online', () => {
  it('prerenders a hidden placeholder in the same spot', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToString(<MemoryRouter><SiteFooter /></MemoryRouter>)
    const days = [...host.querySelectorAll('.site-footer-age span')].find(s => s.textContent?.includes('footer_days_online'))!
    expect(days).toBeTruthy()
    expect(days.getAttribute('style')).toContain('visibility:hidden')
    expect(days.getAttribute('aria-hidden')).toBe('true')
  })

  it('shows the real count after mount', () => {
    render(<MemoryRouter><SiteFooter /></MemoryRouter>)
    const days = screen.getByText('footer_days_online')
    expect(days.getAttribute('style') ?? '').not.toContain('hidden')
    expect(days.getAttribute('aria-hidden')).toBeNull()
  })
})
