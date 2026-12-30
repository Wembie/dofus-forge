// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useLayoutEffect } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, Outlet, createRoutesStub, useLocation } from 'react-router'
import '@/test/i18n.ts'
import type { BuildRow } from '@/features/builds/api.ts'
import { rememberExploreScroll } from '@/features/builds/exploreReturn.ts'

const api = vi.hoisted(() => ({ fetchPublicBuilds: vi.fn(), fetchCommunityStats: vi.fn(), fetchTags: vi.fn() }))
vi.mock('@/features/builds/publicBuilds.ts', async original => ({ ...await original<typeof import('@/features/builds/publicBuilds.ts')>(), ...api }))
vi.mock('@/features/builds/BuildCard.tsx', () => ({ BuildCard: ({ build }: { build: BuildRow }) => <article>{build.name}</article> }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))
vi.mock('@/data/buildCatalog.server.ts', () => ({ catalogCounts: async () => null }))

const { ExplorePage } = await import('../ExplorePage.tsx')

const rows = (count: number, from = 0) => Array.from({ length: count }, (_, i) => ({ id: `b${from + i}`, name: `Build ${from + i}` }) as BuildRow)

function Probe() {
  const location = useLocation()
  return <><output data-testid="url">{location.search}</output><Outlet /></>
}

function renderExplore(entry: string | { pathname: string; search: string; state?: unknown }) {
  const Stub = createRoutesStub([{
    Component: Probe,
    children: [{ path: '/explore', Component: ExplorePage, HydrateFallback: () => null, loader: () => null }],
  }])
  render(<Stub initialEntries={[entry as string]} />)
}
const url = () => new URLSearchParams(screen.getByTestId('url').textContent ?? '')
const scrollTo = vi.fn()

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.fetchCommunityStats.mockResolvedValue({ data: null, error: 'offline' })
  api.fetchTags.mockResolvedValue([])
  api.fetchPublicBuilds.mockImplementation(async (opts: { page: number; pageSize?: number }) => {
    const size = opts.pageSize ?? 24
    return { data: rows(size, opts.page * size), error: null, count: opts.page === 0 ? 100 : null }
  })
  scrollTo.mockClear()
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo
  sessionStorage.clear()
})
afterEach(cleanup)

describe('Explore community block on phones', () => {
  it('is hidden by CSS on phones until hydration decides, then left to the page (no layout shift)', async () => {
    const css = (await import('node:fs')).readFileSync('src/pages/explore.css', 'utf8')
    expect(css).toMatch(/@media \(max-width: 999px\) \{\s*\.explore-community\[data-auto-collapse\] > \[id\] \{ display: none; \}/)
    renderExplore('/explore')
    const section = await screen.findByRole('region', { name: 'explore_community' })
    expect(section.hasAttribute('data-auto-collapse')).toBe(false)
    expect(within(section).getByRole('button', { expanded: false })).toBeTruthy()
  })
})

describe('Explore keeps your place', () => {
  it('writes the loaded page to the URL on "Load more"', async () => {
    renderExplore('/explore?class=iop')
    fireEvent.click(await screen.findByRole('button', { name: /explore_load_more/ }, { timeout: 5000 }))
    await waitFor(() => expect(url().get('page')).toBe('2'))
    expect(url().get('class')).toBe('iop')
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 24, classSlug: 'iop' }))
    expect(screen.getAllByRole('article')).toHaveLength(48)
  })

  it('shows each build once when one is published between two pages', async () => {
    api.fetchPublicBuilds.mockImplementation(async (opts: { page: number }) => opts.page === 0
      ? { data: rows(24), error: null, count: 30 }
      : { data: rows(7, 23), error: null, count: null })
    renderExplore('/explore')
    fireEvent.click(await screen.findByRole('button', { name: /explore_load_more/ }, { timeout: 5000 }))
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(30))
    expect(new Set(screen.getAllByRole('article').map(el => el.textContent)).size).toBe(30)
    expect(screen.queryByRole('button', { name: /explore_load_more/ })).toBeNull()
  })

  it('brings back every page in the URL with one request', async () => {
    renderExplore('/explore?page=3')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(72))
    expect(api.fetchPublicBuilds).toHaveBeenCalledTimes(1)
    expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ page: 0, pageSize: 72 }))
    fireEvent.click(screen.getByRole('button', { name: /explore_load_more/ }))
    await waitFor(() => expect(url().get('page')).toBe('4'))
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3, pageSize: 24 }))
  })

  it('caps how many pages a link can ask for and ignores junk', async () => {
    renderExplore('/explore?page=999')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ page: 0, pageSize: 120 })))
    cleanup()
    api.fetchPublicBuilds.mockClear()
    renderExplore('/explore?page=abc')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ page: 0, pageSize: 24 })))
  })

  it('starts over at page 1 when a filter changes', async () => {
    renderExplore('/explore?page=2')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(48))
    fireEvent.change(screen.getAllByLabelText('lib_sort')[0], { target: { value: 'likes' } })
    await waitFor(() => expect(url().get('sort')).toBe('likes'))
    expect(url().get('page')).toBeNull()
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'likes', page: 0, pageSize: 24 })))
  })

  it('remembers the last Explore search for the build page links', async () => {
    renderExplore('/explore?class=iop&page=2')
    await waitFor(() => expect(sessionStorage.getItem('df:explore-search')).toBe('class=iop&page=2'))
  })

  it('restores the scroll once the cards are back when returning from a build', async () => {
    rememberExploreScroll('page=2', 1800)
    renderExplore({ pathname: '/explore', search: '?page=2', state: { exploreReturn: true } })
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 1800, behavior: 'instant' }))
  })

  it('does not jump to an old scroll position when opened from a link', async () => {
    rememberExploreScroll('', 1800)
    const Stub = createRoutesStub([{
      Component: Probe,
      children: [
        { path: '/', Component: () => <Link to="/explore">go</Link> },
        { path: '/explore', Component: ExplorePage, HydrateFallback: () => null, loader: () => null },
      ],
    }])
    render(<Stub initialEntries={['/']} />)
    fireEvent.click(await screen.findByRole('link', { name: 'go' }))
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(24))
    expect(scrollTo).not.toHaveBeenCalledWith(expect.objectContaining({ top: 1800 }))
  })
})

describe('Explore remembers the place it was left at', () => {
  it('keeps the saved offset when the next page resets the scroll to the top', async () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { cb(0); return 1 })
    // Stands in for ScrollRestoration: the build page scrolls to the top in its commit.
    function BuildPage() {
      useLayoutEffect(() => {
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
        window.dispatchEvent(new Event('scroll'))
      }, [])
      return <p>build page</p>
    }
    function ExploreWithCardLink() {
      return <><ExplorePage /><Link to="/build/b1">open build</Link></>
    }
    const Stub = createRoutesStub([{
      Component: Probe,
      children: [
        { path: '/explore', Component: ExploreWithCardLink, HydrateFallback: () => null, loader: () => null },
        { path: '/build/:id', Component: BuildPage },
      ],
    }])
    try {
      render(<Stub initialEntries={['/explore']} />)
      await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(24))
      Object.defineProperty(window, 'scrollY', { value: 2500, configurable: true })
      window.dispatchEvent(new Event('scroll'))
      expect(JSON.parse(sessionStorage.getItem('df:explore-scroll') ?? '{}').y).toBe(2500)
      fireEvent.click(screen.getByRole('link', { name: 'open build' }))
      await screen.findByText('build page')
      expect(JSON.parse(sessionStorage.getItem('df:explore-scroll') ?? '{}').y).toBe(2500)
    } finally {
      raf.mockRestore()
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    }
  })
})

describe('Explore search box', () => {
  const box = () => screen.getByRole('searchbox') as HTMLInputElement
  const wait = (ms: number) => act(() => new Promise(resolve => setTimeout(resolve, ms)))

  it('Reset clears the filters for good when a text was typed too', async () => {
    renderExplore('/explore?q=gob&class=iop&level_min=100')
    await waitFor(() => expect(box().value).toBe('gob'))
    fireEvent.click(screen.getByRole('button', { name: 'lib_reset' }))
    await waitFor(() => expect(url().toString()).toBe(''))
    await wait(500)
    expect(url().toString()).toBe('')
    expect(box().value).toBe('')
  })

  it('keeps a filter chosen right after typing, and the text', async () => {
    renderExplore('/explore')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(24))
    fireEvent.change(box(), { target: { value: 'agi' } })
    fireEvent.change(screen.getAllByLabelText('lib_sort')[0], { target: { value: 'likes' } })
    await waitFor(() => expect(url().get('q')).toBe('agi'))
    expect(url().get('sort')).toBe('likes')
    expect(box().value).toBe('agi')
  })

  it('keeps that filter when the page is still applying it as the text is sent', async () => {
    let delay = 0
    const Stub = createRoutesStub([{
      Component: Probe,
      children: [{ path: '/explore', Component: ExplorePage, HydrateFallback: () => null, loader: () => new Promise(resolve => setTimeout(() => resolve(null), delay)) }],
    }])
    render(<Stub initialEntries={['/explore']} />)
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(24))
    delay = 600
    fireEvent.change(box(), { target: { value: 'agi' } })
    fireEvent.change(screen.getAllByLabelText('lib_sort')[0], { target: { value: 'likes' } })
    await waitFor(() => expect(url().get('q')).toBe('agi'), { timeout: 4000 })
    expect(url().get('sort')).toBe('likes')
  })

  it('follows the URL when a link to Explore drops the search', async () => {
    function WithHeaderLink() {
      return <><Link to="/explore">header link</Link><ExplorePage /></>
    }
    const Stub = createRoutesStub([{
      Component: Probe,
      children: [{ path: '/explore', Component: WithHeaderLink, HydrateFallback: () => null, loader: () => null }],
    }])
    render(<Stub initialEntries={['/explore?q=gob']} />)
    await waitFor(() => expect(box().value).toBe('gob'))
    fireEvent.click(screen.getByRole('link', { name: 'header link' }))
    await waitFor(() => expect(url().toString()).toBe(''))
    await waitFor(() => expect(box().value).toBe(''))
    await waitFor(() => expect(screen.queryByText('explore_searching')).toBeNull())
    await wait(500)
    expect(url().toString()).toBe('')
  })
})

describe('Explore level filter', () => {
  it('reads the level range from the URL and sends it to the query', async () => {
    renderExplore('/explore?level_min=150&level_max=199')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ minLevel: 150, maxLevel: 199 })))
    const active = screen.getByRole('group', { name: 'explore_active' })
    expect(within(active).getByRole('button', { name: 'explore_level_remove' }).textContent).toContain('explore_level_range')
  })

  it('ignores out-of-range or swapped values from a link', async () => {
    renderExplore('/explore?level_min=180&level_max=60')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ minLevel: 60, maxLevel: 180 })))
    cleanup()
    api.fetchPublicBuilds.mockClear()
    renderExplore('/explore?level_min=0&level_max=999')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ minLevel: null, maxLevel: null })))
  })

  it('applies a range from the filters dialog and resets the page', async () => {
    renderExplore('/explore?page=2')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(48))
    fireEvent.click(screen.getByRole('button', { name: /explore_filters/ }))
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 })
    fireEvent.change(within(dialog).getByLabelText('explore_level_min'), { target: { value: '120' } })
    fireEvent.change(within(dialog).getByLabelText('explore_level_max'), { target: { value: '200' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /explore_apply/ }))
    await waitFor(() => expect(url().get('level_min')).toBe('120'))
    expect(url().get('level_max')).toBeNull()
    expect(url().get('page')).toBeNull()
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ minLevel: 120, maxLevel: null, page: 0 })))
    expect(screen.getByRole('button', { name: /explore_filters/ }).textContent).toContain('1')
  })

  it('removes the range from its chip', async () => {
    renderExplore('/explore?level_max=100')
    fireEvent.click(await screen.findByRole('button', { name: 'explore_level_remove' }))
    await waitFor(() => expect(url().get('level_max')).toBeNull())
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ maxLevel: null })))
  })
})

describe('Explore build language filter', () => {
  it('reads build_lang from the URL, sends it to the query and counts it as a filter', async () => {
    renderExplore('/explore?build_lang=fr')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ language: 'fr' })))
    const active = screen.getByRole('group', { name: 'explore_active' })
    expect(within(active).getByRole('button', { name: 'build_lang_remove' }).textContent).toContain('build_lang_name_fr')
    expect(screen.getByRole('button', { name: /explore_filters/ }).textContent).toContain('1')
  })

  it('ignores a language the site does not have', async () => {
    renderExplore('/explore?build_lang=de')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ language: null })))
    expect(screen.queryByRole('button', { name: 'build_lang_remove' })).toBeNull()
  })

  it('applies a language from the filters dialog and resets the page', async () => {
    renderExplore('/explore?page=2')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(48))
    fireEvent.click(screen.getByRole('button', { name: /explore_filters/ }))
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 })
    const select = within(dialog).getByLabelText('build_lang_filter_label') as HTMLSelectElement
    expect(select.value).toBe('')
    fireEvent.change(select, { target: { value: 'pt' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /explore_apply/ }))
    await waitFor(() => expect(url().get('build_lang')).toBe('pt'))
    expect(url().get('lang')).toBeNull()
    expect(url().get('page')).toBeNull()
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ language: 'pt', page: 0 })))
  })

  it('removes the language from its chip', async () => {
    renderExplore('/explore?build_lang=es&class=iop')
    fireEvent.click(await screen.findByRole('button', { name: 'build_lang_remove' }))
    await waitFor(() => expect(url().get('build_lang')).toBeNull())
    expect(url().get('class')).toBe('iop')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ language: null })))
  })
})

describe('Explore when a load fails', () => {
  it('says the tag filter is off when the tag list could not be loaded', async () => {
    renderExplore('/explore?tag=pvp')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(24))
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ tagId: null }))
    expect(screen.getByText('explore_unknown_tag')).toBeTruthy()
  })

  it('applies a known tag without a notice', async () => {
    api.fetchTags.mockResolvedValue([{ id: 7, name: 'pvp', category: 'playstyle' }])
    renderExplore('/explore?tag=pvp')
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ tagId: 7 })))
    expect(screen.queryByText('explore_unknown_tag')).toBeNull()
  })

  const offline = { data: [], error: 'Failed to fetch', count: null }

  it('keeps the builds of the previous search, says so, and retries the new one', async () => {
    renderExplore('/explore')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(24))
    api.fetchPublicBuilds.mockResolvedValueOnce(offline)
    fireEvent.change(screen.getAllByLabelText('lib_sort')[0], { target: { value: 'rating' } })
    expect((await screen.findByRole('alert')).textContent).toContain('explore_stale_filters')
    expect(screen.getAllByRole('article')).toHaveLength(24)
    expect(screen.queryByText('explore_load_error')).toBeNull()
    // "Load more" would append the new search's page 2 to the old list.
    expect(screen.queryByRole('button', { name: /explore_load_more/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'rating', page: 0, pageSize: 24 }))
    expect(screen.getByRole('button', { name: /explore_load_more/ })).toBeTruthy()
  })

  it('says the list is only out of date when it is the same search', async () => {
    renderExplore('/explore')
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(24))
    const sort = () => screen.getAllByLabelText('lib_sort')[0]
    api.fetchPublicBuilds.mockResolvedValue(offline)
    fireEvent.change(sort(), { target: { value: 'likes' } })
    expect((await screen.findByRole('alert')).textContent).toContain('explore_stale_filters')
    fireEvent.change(sort(), { target: { value: 'recent' } })
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/^explore_stale(?!_filters)/))
    expect(screen.getAllByRole('article')).toHaveLength(24)
  })

  it('still shows the full error with nothing to keep', async () => {
    api.fetchPublicBuilds.mockResolvedValue(offline)
    renderExplore('/explore?sort=rating')
    expect((await screen.findAllByText('explore_load_error')).length).toBeGreaterThan(0)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'explore_retry' })).toBeTruthy()
  })
})
