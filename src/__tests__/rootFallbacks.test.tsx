// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import { renderToString } from 'react-dom/server'
import { createMemoryRouter, RouterProvider } from 'react-router'
import '@/test/i18n.ts'

const gate = vi.hoisted(() => ({ loaded: 0 }))
vi.mock('../features/auth/ConsentGate.tsx', () => {
  gate.loaded++
  return { ConsentGate: () => <p>consent window</p> }
})

const { HydrateFallback, ErrorBoundary, ConsentGateWhenDue, BOOT_SCRIPT } = await import('../root.tsx')
const { useAuthStore } = await import('../store/authStore.ts')
const { LEGAL_DOCS, legalAcceptance } = await import('../features/auth/legal.ts')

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

describe('ConsentGateWhenDue', () => {
  const signIn = (meta: Record<string, unknown>) => useAuthStore.setState({
    session: { user: { id: 'u1', user_metadata: meta, app_metadata: { provider: 'email' } } } as unknown as Session,
  })
  afterEach(() => useAuthStore.setState({ session: null }))

  it('loads nothing for a visitor or an account that has accepted everything', () => {
    render(<ConsentGateWhenDue />)
    signIn({ username: 'brasa', ...legalAcceptance(LEGAL_DOCS) })
    render(<ConsentGateWhenDue />)
    expect(gate.loaded).toBe(0)
    expect(screen.queryByText('consent window')).toBeNull()
  })

  it('loads the consent window for an account with documents to accept', async () => {
    signIn({ username: 'brasa' })
    render(<ConsentGateWhenDue />)
    await waitFor(() => expect(screen.getByText('consent window')).toBeTruthy())
    expect(gate.loaded).toBe(1)
  })
})

describe('boot script: an asset that fails again after its reload', () => {
  afterEach(() => { sessionStorage.clear(); document.getElementById('df-stuck')?.remove() })

  it('says the page could not finish loading and offers a reload, in the page language', () => {
    document.documentElement.lang = 'es'
    sessionStorage.setItem('df-stale-asset-reload', String(Date.now()))
    new Function(BOOT_SCRIPT)()
    const script = document.createElement('script')
    script.src = '/assets/entry.client-zz.js'
    document.head.appendChild(script)
    script.dispatchEvent(new Event('error'))
    const box = document.getElementById('df-stuck')!
    expect(box.getAttribute('role')).toBe('alert')
    expect(box.textContent).toContain('La página no terminó de cargar.')
    expect(box.querySelector('button')!.textContent).toBe('Recargar')
    script.dispatchEvent(new Event('error'))
    expect(document.querySelectorAll('#df-stuck')).toHaveLength(1)
    document.documentElement.lang = 'en'
  })
})

