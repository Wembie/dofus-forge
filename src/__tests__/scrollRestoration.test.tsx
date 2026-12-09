// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { Link, MemoryRouter, Outlet, RouterProvider, createMemoryRouter, useSearchParams } from 'react-router'
import { Layout } from '../root.tsx'

// The layout's framework pieces need the React Router build context; a marker
// stands in for ScrollRestoration so the test can see the layout renders it.
vi.mock('react-router', async importOriginal => ({
  ...await importOriginal<typeof import('react-router')>(),
  Links: () => null,
  Scripts: () => null,
  ScrollRestoration: () => <i data-scroll-restoration="" />,
}))

const { ScrollRestoration } = await vi.importActual<typeof import('react-router')>('react-router')

afterEach(cleanup)

describe('root layout', () => {
  it('renders ScrollRestoration', () => {
    const html = renderToString(<MemoryRouter initialEntries={['/explore']}><Layout><main /></Layout></MemoryRouter>)
    expect(html).toContain('data-scroll-restoration')
  })
})

describe('scroll on navigation', () => {
  const scrollTo = vi.fn()
  beforeEach(() => {
    scrollTo.mockClear()
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo
  })

  function Filters() {
    const [, setParams] = useSearchParams()
    return <button type="button" onClick={() => setParams({ class: 'iop' }, { replace: true, preventScrollReset: true })}>filter</button>
  }

  function renderApp() {
    const router = createMemoryRouter([{
      element: <><Outlet /><ScrollRestoration /></>,
      children: [
        { path: '/explore', element: <><Filters /><Link to="/build/1">open</Link></> },
        { path: '/build/:id', element: <p>build</p> },
      ],
    }], { initialEntries: ['/explore'] })
    render(<RouterProvider router={router} />)
    scrollTo.mockClear()
    return router
  }

  it('opens a build from Explore at the top of the page', async () => {
    renderApp()
    await act(async () => { fireEvent.click(screen.getByText('open')) })
    expect(screen.getByText('build')).toBeTruthy()
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0)
  })

  it('keeps the scroll position when a page only rewrites its query', async () => {
    const router = renderApp()
    await act(async () => { fireEvent.click(screen.getByText('filter')) })
    expect(router.state.location.search).toBe('?class=iop')
    expect(scrollTo).not.toHaveBeenCalled()
  })
})
