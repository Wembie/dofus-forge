// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Outlet, createRoutesStub, useLocation } from 'react-router'
import type { Session } from '@supabase/supabase-js'
import '@/test/i18n.ts'
import type { BuildRow } from '@/features/builds/api.ts'
import { useAuthStore, type Profile } from '@/store/authStore.ts'
import { SIGN_IN_EVENT } from '@/features/auth/requestSignIn.ts'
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

const rows = (count: number, from = 0, label = 'Build') => Array.from({ length: count }, (_, i) => ({ id: `b${from + i}`, name: `${label} ${from + i}` }) as BuildRow)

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
const signIn = (following_count = 3) => useAuthStore.setState({
  loading: false,
  session: { user: { id: 'me' } } as Session,
  profile: { id: 'me', following_count } as Profile,
})
const signOut = () => useAuthStore.setState({ loading: false, session: null, profile: null })
const scrollTo = vi.fn()

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.fetchCommunityStats.mockResolvedValue({ data: null, error: 'offline' })
  api.fetchTags.mockResolvedValue([])
  api.fetchPublicBuilds.mockImplementation(async (opts: { page: number; pageSize?: number; following?: boolean }) => {
    const size = opts.pageSize ?? 24
    return { data: rows(size, opts.page * size, opts.following ? 'Followed' : 'Build'), error: null, count: opts.page === 0 ? 100 : null }
  })
  scrollTo.mockClear()
  window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo
  sessionStorage.clear()
  signIn()
})
afterEach(cleanup)

describe('Explore "People I follow"', () => {
  it('switches to the followed feed through ?feed=following and keeps the other filters', async () => {
    renderExplore('/explore?class=cra&page=2')
    await screen.findAllByText(/^Build /, undefined, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: 'explore_feed_following' }))
    await waitFor(() => expect(url().get('feed')).toBe('following'))
    expect(url().get('class')).toBe('cra')
    expect(url().get('page')).toBeNull()
    await screen.findAllByText(/^Followed /)
    expect(screen.queryByText(/^Build /)).toBeNull()
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ following: true, classSlug: 'cra', page: 0 }))
    expect(screen.getByRole('button', { name: 'explore_feed_following' }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('heading', { name: 'explore_following_results' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'explore_feed_all' }))
    await waitFor(() => expect(url().get('feed')).toBeNull())
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ following: false }))
  })

  it('ignores an unknown feed value', async () => {
    renderExplore('/explore?feed=everyone')
    await screen.findAllByText(/^Build /, undefined, { timeout: 5000 })
    expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ following: false }))
  })

  it('pages the followed feed and brings it back with its page and scroll', async () => {
    rememberExploreScroll('feed=following&page=2', 900)
    renderExplore({ pathname: '/explore', search: '?feed=following&page=2', state: { exploreReturn: true } })
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(48), { timeout: 5000 })
    expect(api.fetchPublicBuilds).toHaveBeenCalledTimes(1)
    expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ following: true, page: 0, pageSize: 48 }))
    await waitFor(() => expect(scrollTo).toHaveBeenCalledWith({ top: 900, behavior: 'instant' }))
    fireEvent.click(screen.getByRole('button', { name: /explore_load_more/ }))
    await waitFor(() => expect(url().get('page')).toBe('3'))
    expect(url().get('feed')).toBe('following')
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ following: true, page: 2, pageSize: 24 }))
  })

  it('waits for the session check before reading the feed', async () => {
    useAuthStore.setState({ loading: true, session: null, profile: null })
    renderExplore('/explore?feed=following')
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(api.fetchPublicBuilds).not.toHaveBeenCalled()
    act(() => signIn())
    await screen.findAllByText(/^Followed /, undefined, { timeout: 5000 })
  })

  it('asks a signed-out reader to sign in instead of loading anything', async () => {
    signOut()
    const opened = vi.fn()
    window.addEventListener(SIGN_IN_EVENT, opened)
    renderExplore('/explore?feed=following')
    expect(await screen.findByRole('heading', { name: 'explore_following_signin_title' }, { timeout: 5000 })).toBeTruthy()
    expect(api.fetchPublicBuilds).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /explore_load_more/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'explore_following_signin' }))
    expect(opened).toHaveBeenCalledTimes(1)
    act(() => signIn())
    await screen.findAllByText(/^Followed /)
    window.removeEventListener(SIGN_IN_EVENT, opened)
  })

  it('opens the sign-in window when a signed-out reader picks the tab', async () => {
    signOut()
    const opened = vi.fn()
    window.addEventListener(SIGN_IN_EVENT, opened)
    renderExplore('/explore')
    await screen.findAllByText(/^Build /, undefined, { timeout: 5000 })
    fireEvent.click(screen.getByRole('button', { name: 'explore_feed_following' }))
    expect(opened).toHaveBeenCalledTimes(1)
    expect(await screen.findByRole('heading', { name: 'explore_following_signin_title' })).toBeTruthy()
    window.removeEventListener(SIGN_IN_EVENT, opened)
  })

  it('explains how to follow someone when the reader follows nobody', async () => {
    signIn(0)
    api.fetchPublicBuilds.mockResolvedValue({ data: [], error: null, count: 0 })
    renderExplore('/explore?feed=following')
    expect(await screen.findByRole('heading', { name: 'explore_following_none_title' }, { timeout: 5000 })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'explore_following_find' }).getAttribute('href')).toMatch(/\/community$/)
    fireEvent.click(screen.getAllByRole('button', { name: 'explore_feed_all' }).at(-1)!)
    await waitFor(() => expect(url().get('feed')).toBeNull())
  })

  it('says the followed players have no builds yet', async () => {
    signIn(4)
    api.fetchPublicBuilds.mockResolvedValue({ data: [], error: null, count: 0 })
    renderExplore('/explore?feed=following')
    expect(await screen.findByRole('heading', { name: 'explore_following_empty_title' }, { timeout: 5000 })).toBeTruthy()
  })

  it('falls back to the regular no-results state when filters are active', async () => {
    api.fetchPublicBuilds.mockResolvedValue({ data: [], error: null, count: 0 })
    renderExplore('/explore?feed=following&class=iop')
    expect(await screen.findByRole('heading', { name: 'explore_no_results' }, { timeout: 5000 })).toBeTruthy()
  })
})
