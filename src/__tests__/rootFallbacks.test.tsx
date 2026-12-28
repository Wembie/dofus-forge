// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '@/test/i18n.ts'

const { HydrateFallback, ErrorBoundary } = await import('../root.tsx')

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('HydrateFallback', () => {
  it('prerenders a label-free status, so the English fallback HTML matches any language', () => {
    const html = renderToString(<HydrateFallback />)
    expect(html).toContain('role="status"')
    expect(html).not.toContain('loading_page')
  })

  it('announces the page is loading once hydrated', () => {
    render(<HydrateFallback />)
    expect(screen.getByRole('status').textContent).toBe('loading_page')
  })
})

describe('ErrorBoundary', () => {
  function renderError(path = '/fr/b/xyz') {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const router = createMemoryRouter([{ path: '*', Component: () => { throw new Error('boom') }, ErrorBoundary }], { initialEntries: [path] })
    render(<RouterProvider router={router} />)
  }

  it('offers retry, home in the page language and a report link', () => {
    renderError()
    expect(screen.getByRole('button', { name: 'error_page_retry' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'error_page_home' }).getAttribute('href')).toBe('/fr')
    const report = screen.getByRole('link', { name: 'error_page_report' })
    expect(report.getAttribute('href')).toBe('https://discord.gg/Rv8q4C8C5j')
    expect(report.getAttribute('rel')).toContain('noopener')
  })

})
