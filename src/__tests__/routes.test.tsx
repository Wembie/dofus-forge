// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter, matchRoutes, type RouteObject } from 'react-router'
import type { RouteConfigEntry } from '@react-router/dev/routes'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))

const { default: routes } = await import('../routes.ts')
const { default: LangRoute } = await import('../LangRoute.tsx')
const { NotFoundPage } = await import('../pages/NotFoundPage.tsx')

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const NOT_FOUND = 'pages/NotFoundPage.tsx'

// The real route tree, with every page but the 404 replaced by a marker.
function toObjects(entries: RouteConfigEntry[]): RouteObject[] {
  return entries.map(r => {
    const Component = r.file === NOT_FOUND ? NotFoundPage
      : r.file === 'LangRoute.tsx' ? LangRoute
      : () => <p data-testid="page">{r.file}</p>
    return r.index
      ? { id: r.id, index: true, Component }
      : { id: r.id, path: r.path, Component, children: r.children && toObjects(r.children) }
  })
}
const tree = toObjects(routes)

const fileFor = (path: string) => {
  const leaf = matchRoutes(tree, path)?.at(-1)?.route.id
  const find = (entries: RouteConfigEntry[]): string | undefined => {
    for (const r of entries) {
      if (r.id === leaf) return r.file
      const inner = r.children && find(r.children)
      if (inner) return inner
    }
  }
  return find(routes)
}

const UUID = '26ba3a5b-43a7-4e5d-ae86-4abb11865e4e'

describe('route table', () => {
  it.each([
    ['/', 'pages/BuilderPage.tsx'],
    ['/es', 'pages/BuilderPage.tsx'],
    ['/en', 'pages/BuilderPage.tsx'],
    ['/fr/', 'pages/BuilderPage.tsx'],
    ['/explore', 'pages/ExplorePage.tsx'],
    ['/es/community', 'pages/CommunityPage.tsx'],
    [`/build/${UUID}`, 'pages/BuildDetailPage.tsx'],
    [`/pt/build/${UUID}`, 'pages/BuildDetailPage.tsx'],
    ['/u/someone', 'pages/UserProfilePage.tsx'],
    ['/es/u/someone', 'pages/UserProfilePage.tsx'],
    ['/fr/c/abc', 'pages/CollectionPage.tsx'],
    ['/es/my-builds', 'pages/MyBuildsPage.tsx'],
    ['/account', 'pages/AccountPage.tsx'],
    ['/pt/admin/ranks', 'pages/AdminRanksPage.tsx'],
    ['/en/classes/iop', 'pages/ClassGuidePage.tsx'],
    ['/sets/gobball-set', 'pages/SetPage.tsx'],
    ['/es/events', 'pages/EventsPage.tsx'],
  ])('%s still resolves to its page', (path, file) => {
    expect(fileFor(path)).toBe(file)
  })

  it.each(['/es/xyz', '/xyz', '/en/nope/deeper', '/fr/explore/extra', '/es/u', '/build', '/pt/admin/nope'])(
    '%s is the 404 page, never the planner',
    path => expect(fileFor(path)).toBe(NOT_FOUND),
  )

  // The Worker serves these prerendered files for unknown paths (serveNotFound).
  it('prerenders the 404 page under every language prefix, outside the sitemap', () => {
    for (const prefix of ['', '/en', '/es', '/fr', '/pt']) expect(fileFor(`${prefix}/not-found`)).toBe(NOT_FOUND)
    const config = readFileSync(join(__dirname, '..', '..', 'react-router.config.ts'), 'utf8')
    expect(config).toMatch(/const NOT_FOUND_PAGE = 'not-found'/)
    expect(config.slice(config.indexOf('prerender: async')).split('buildEnd')[0]).toContain('NOT_FOUND_PAGE')
    expect(config.slice(config.indexOf('async function writeSitemap'), config.indexOf('async function writeCosmeticCatalog'))).not.toContain('NOT_FOUND_PAGE')
    expect(config.slice(config.indexOf('const STATIC_PAGES'), config.indexOf('const NOT_FOUND_PAGE'))).not.toContain("'not-found'")
  })
})

describe('NotFoundPage', () => {
  const open = (path: string) => render(<RouterProvider router={createMemoryRouter(tree, { initialEntries: [path] })} />)

  it('renders for an unknown /es path instead of the planner, with its links and noindex', async () => {
    open('/es/xyz')
    expect(await screen.findByRole('heading', { level: 1, name: 'not_found_title' })).toBeTruthy()
    expect(screen.queryByTestId('page')).toBeNull()
    expect(screen.getByRole('link', { name: 'not_found_planner' }).getAttribute('href')).toBe('/es')
    expect(screen.getByRole('link', { name: 'explore_open' }).getAttribute('href')).toBe('/es/explore')
    expect(screen.getByRole('link', { name: 'nav_community' }).getAttribute('href')).toBe('/es/community')
    expect(screen.getByRole('button', { name: 'palette_open' })).toBeTruthy()
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, follow')
  })

  it('opens the command palette from its search button', async () => {
    const opened = vi.fn()
    window.addEventListener('forge:open-palette', opened)
    open('/xyz')
    ;(await screen.findByRole('button', { name: 'palette_open' })).click()
    window.removeEventListener('forge:open-palette', opened)
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('takes an unprefixed unknown path to the saved language', async () => {
    localStorage.setItem('dofus-forge-lang', 'fr')
    const router = createMemoryRouter(tree, { initialEntries: ['/xyz'] })
    render(<RouterProvider router={router} />)
    expect(await screen.findByRole('heading', { level: 1, name: 'not_found_title' })).toBeTruthy()
    await vi.waitFor(() => expect(router.state.location.pathname).toBe('/fr/xyz'))
    expect(screen.getByRole('link', { name: 'not_found_planner' }).getAttribute('href')).toBe('/fr')
  })
})
