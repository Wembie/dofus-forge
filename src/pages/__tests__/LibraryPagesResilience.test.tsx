// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'

const api = vi.hoisted(() => ({
  fetchCollection: vi.fn(),
  fetchMyBuilds: vi.fn(),
  fetchMyBookmarkedBuilds: vi.fn(),
  fetchUserCollections: vi.fn(),
}))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))
vi.mock('@/features/library/LibraryParts.tsx', async original => ({
  ...await original<typeof import('@/features/library/LibraryParts.tsx')>(),
  LibraryCard: ({ build }: { build: { name: string } }) => <article>{build.name}</article>,
}))

const { CollectionPage } = await import('../CollectionPage.tsx')
const { MyBuildsPage } = await import('../MyBuildsPage.tsx')

const row = (id: string, name: string, extra: object = {}) => ({
  id, name, class_slug: 'iop', gender: 'male', level: 200, visibility: 'private', like_count: 0, view_count: 0, avg_rating: 0,
  comment_count: 0, created_at: `2026-12-0${id.length}T00:00:00Z`, snapshot: { v: 1, c: 'iop', l: 200, a: [], s: 0, e: [] }, ...extra,
})
const names = () => screen.queryAllByRole('article').map(a => a.textContent)

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  useAuthStore.setState({ session: { user: { id: 'me' } } as never, loading: false })
})
afterEach(cleanup)

describe('my builds', () => {
  it('a slow answer for the previous account never replaces the current one', async () => {
    let releaseFirst: (v: unknown) => void = () => {}
    api.fetchMyBuilds.mockImplementation((userId: string) => (userId === 'me'
      ? new Promise(r => { releaseFirst = r })
      : Promise.resolve({ data: [row('b2', 'Other account build')], error: null })))
    render(<MemoryRouter initialEntries={['/my-builds']}><MyBuildsPage /></MemoryRouter>)
    act(() => useAuthStore.setState({ session: { user: { id: 'other' } } as never }))
    expect(await screen.findByText('Other account build')).toBeTruthy()
    await act(async () => { releaseFirst({ data: [row('b1', 'Stale build')], error: null }) })
    expect(screen.queryByText('Stale build')).toBeNull()
    expect(screen.getByText('Other account build')).toBeTruthy()
  })

  it('does not fetch again when only the session object changes (token refresh)', async () => {
    api.fetchMyBuilds.mockResolvedValue({ data: [row('b1', 'Mine')], error: null })
    render(<MemoryRouter initialEntries={['/my-builds']}><MyBuildsPage /></MemoryRouter>)
    expect(await screen.findByText('Mine')).toBeTruthy()
    act(() => useAuthStore.setState({ session: { user: { id: 'me' }, access_token: 'new' } as never }))
    await act(async () => { await new Promise(r => setTimeout(r, 10)) })
    expect(api.fetchMyBuilds).toHaveBeenCalledTimes(1)
  })

  it('filters by name, accents and case ignored', async () => {
    api.fetchMyBuilds.mockResolvedValue({ data: [row('b1', 'Crâ Feu'), row('b22', 'Iop Terre'), row('b333', 'Cra Air')], error: null })
    render(<MemoryRouter initialEntries={['/my-builds']}><MyBuildsPage /></MemoryRouter>)
    await screen.findByText('Iop Terre')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'CRA' } })
    await waitFor(() => expect(names()).toEqual(['Cra Air', 'Crâ Feu']))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } })
    await waitFor(() => expect(names()).toHaveLength(3))
  })
})

describe('collection page', () => {
  const collection = (builds: ReturnType<typeof row>[]) => ({
    id: 'c1', user_id: 'someone', name: 'PvP', description: null, is_public: true, updated_at: '', build_count: builds.length, builds, profiles: { username: 'tinta' },
  })
  const show = () => render(<MemoryRouter initialEntries={['/c/c1']}><Routes><Route path="/c/:id" element={<CollectionPage />} /></Routes></MemoryRouter>)

  it('does not reload when only the session object changes (token refresh)', async () => {
    api.fetchCollection.mockResolvedValue({ data: collection([row('b1', 'Saved build')]), error: null })
    show()
    expect(await screen.findByText('Saved build')).toBeTruthy()
    act(() => useAuthStore.setState({ session: { user: { id: 'me' }, access_token: 'new' } as never }))
    await act(async () => { await new Promise(r => setTimeout(r, 10)) })
    expect(api.fetchCollection).toHaveBeenCalledTimes(1)
    act(() => useAuthStore.setState({ session: { user: { id: 'other' } } as never }))
    await waitFor(() => expect(api.fetchCollection).toHaveBeenCalledTimes(2))
    expect(api.fetchCollection).toHaveBeenLastCalledWith('c1', 'other')
  })

  it('filters the saved builds by the search', async () => {
    api.fetchCollection.mockResolvedValue({ data: collection([row('b1', 'Sacrieur Eau'), row('b22', 'Sram Agi')]), error: null })
    show()
    await screen.findByText('Sram Agi')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sacri' } })
    await waitFor(() => expect(names()).toEqual(['Sacrieur Eau']))
  })
})
