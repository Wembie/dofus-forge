// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'
import type { LibraryCard } from '@/features/library/LibraryParts.tsx'

const api = vi.hoisted(() => ({
  fetchCollection: vi.fn(),
  fetchMyBuilds: vi.fn(),
  fetchMyBookmarkedBuilds: vi.fn(),
  fetchUserCollections: vi.fn(),
  setBuildInCollection: vi.fn(),
}))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))
vi.mock('@/features/library/LibraryParts.tsx', async original => ({
  ...await original<typeof import('@/features/library/LibraryParts.tsx')>(),
  LibraryCard: ({ build, onChanged, onDeleted, onCollected, privacyNote }: Parameters<typeof LibraryCard>[0]) => (
    <>
      <article data-visibility={build.visibility} data-note={Boolean(privacyNote)}>{build.name}</article>
      <button type="button" onClick={() => onChanged?.({ ...build, visibility: 'public' })}>publish {build.name}</button>
      <button type="button" onClick={() => onDeleted?.(build.id)}>delete {build.name}</button>
      <button type="button" onClick={() => onCollected?.()}>collect {build.name}</button>
    </>
  ),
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

describe('collections tab', () => {
  it('is read again after a card put its build in a collection', async () => {
    const list = (name: string) => ({ id: name, user_id: 'me', name, description: null, is_public: false, updated_at: '', build_count: 1 })
    api.fetchMyBuilds.mockResolvedValue({ data: [row('b1', 'Mine')], error: null })
    api.fetchUserCollections.mockResolvedValueOnce({ data: [list('PvP')], error: null }).mockResolvedValue({ data: [list('Nueva'), list('PvP')], error: null })
    render(<MemoryRouter initialEntries={['/my-builds']}><MyBuildsPage /></MemoryRouter>)
    fireEvent.click(await screen.findByRole('button', { name: /my_builds_tab_collections/ }))
    await screen.findByText('PvP')
    fireEvent.click(screen.getByRole('button', { name: /my_builds_tab_mine/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'collect Mine' }))
    fireEvent.click(screen.getByRole('button', { name: /my_builds_tab_collections/ }))
    expect(await screen.findByText('Nueva')).toBeTruthy()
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

  const mine = (builds: ReturnType<typeof row>[]) => ({ ...collection(builds), user_id: 'me' })

  it('shows a visibility change and a deletion at once', async () => {
    api.fetchCollection.mockResolvedValue({ data: mine([row('b1', 'One', { user_id: 'me' }), row('b2', 'Two', { user_id: 'me' })]), error: null })
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'publish One' }))
    expect(screen.getByText('One').dataset.visibility).toBe('public')
    fireEvent.click(screen.getByRole('button', { name: 'delete One' }))
    expect(names()).toEqual(['Two'])
  })

  it('keeps both removals when the second starts before the first ends', async () => {
    api.fetchCollection.mockResolvedValue({ data: mine([row('b1', 'One'), row('b2', 'Two'), row('b3', 'Three')]), error: null })
    const release: (() => void)[] = []
    api.setBuildInCollection.mockImplementation(() => new Promise(r => { release.push(() => r({ error: null })) }))
    show()
    await screen.findByText('One')
    const remove = screen.getAllByRole('button', { name: 'collection_remove_build' }) as HTMLButtonElement[]
    fireEvent.click(remove[0])
    fireEvent.click(remove[1])
    expect(remove.map(b => b.disabled)).toEqual([true, true, false])
    for (const done of release) await act(async () => done())
    expect(names()).toEqual(['Three'])
  })

  it('notes every build visitors of a public collection do not see', async () => {
    const own = (id: string, visibility: string) => row(id, visibility, { user_id: 'me', visibility })
    api.fetchCollection.mockResolvedValue({ data: mine([own('b1', 'private'), own('b2', 'unlisted'), own('b3', 'public')]), error: null })
    show()
    await screen.findByText('unlisted')
    expect(screen.getAllByRole('article').map(a => a.dataset.note)).toEqual(['true', 'true', 'false'])
  })

  it('filters the saved builds by the search', async () => {
    api.fetchCollection.mockResolvedValue({ data: collection([row('b1', 'Sacrieur Eau'), row('b22', 'Sram Agi')]), error: null })
    show()
    await screen.findByText('Sram Agi')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'sacri' } })
    await waitFor(() => expect(names()).toEqual(['Sacrieur Eau']))
  })
})
