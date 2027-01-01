// @vitest-environment jsdom
// "N days online" depends on the visitor's clock, so it is set after mount; the
// prerendered HTML keeps the same line reserved so the footer does not shift.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, useLocation } from 'react-router'
import '@/test/i18n.ts'
import { SiteFooter } from '../SiteFooter.tsx'

afterEach(cleanup)

describe('SiteFooter language links', () => {
  const hrefs = (host: ParentNode) => [...host.querySelectorAll('a[hreflang]')].map(a => a.getAttribute('href'))
  const page = <MemoryRouter initialEntries={['/es/explore?class=cra&q=feu']}><SiteFooter /></MemoryRouter>

  it('keep the filters of the page', () => {
    expect(hrefs(render(page).container)).toEqual(['es/', '', 'fr/', 'pt/'].map(p => `/${p}explore?class=cra&q=feu`))
  })

  it('carry the build the planner just wrote to the address bar', () => {
    let seen = ''
    function Probe() {
      const { pathname, search } = useLocation()
      seen = pathname + search
      return null
    }
    render(<MemoryRouter initialEntries={['/es?b=old']}><Probe /><SiteFooter /></MemoryRouter>)
    window.history.replaceState(null, '', '/es?b=new')
    fireEvent.click(screen.getByRole('link', { name: 'Français' }))
    window.history.replaceState(null, '', '/')
    expect(seen).toBe('/fr?b=new')
  })

  it('are prerendered without a query string', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToString(page)
    expect(hrefs(host)).toEqual(['/es/explore', '/explore', '/fr/explore', '/pt/explore'])
  })
})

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
