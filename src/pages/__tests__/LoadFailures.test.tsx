// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, createRoutesStub } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'

const api = vi.hoisted(() => ({
  fetchCollection: vi.fn(),
  fetchMyBuilds: vi.fn(),
  fetchMyBookmarkedBuilds: vi.fn(),
  fetchUserCollections: vi.fn(),
  fetchBuildById: vi.fn(),
  fetchComments: vi.fn(),
  fetchForks: vi.fn(),
  fetchBuildHistory: vi.fn(),
  fetchProfileByUsername: vi.fn(),
  postComment: vi.fn(),
  fetchVersionSnapshot: vi.fn(),
}))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))

const { CollectionPage } = await import('../CollectionPage.tsx')
const { MyBuildsPage } = await import('../MyBuildsPage.tsx')
const BuildDetailPage = (await import('../BuildDetailPage.tsx')).default
const UserProfilePage = (await import('../UserProfilePage.tsx')).default

const failed = { data: null, error: 'Failed to fetch' }
beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  api.fetchComments.mockResolvedValue({ data: [], error: null })
  api.fetchForks.mockResolvedValue({ data: [], count: 0 })
  api.fetchBuildHistory.mockResolvedValue({ data: [], error: null })
  useAuthStore.setState({ session: { user: { id: 'me' } } as never, loading: false })
})
afterEach(cleanup)

describe('a failed request is not shown as missing content', () => {
  it('collection: offers a retry, and a missing one still says not found', async () => {
    api.fetchCollection.mockResolvedValueOnce(failed).mockResolvedValueOnce({ data: null, error: null })
    render(<MemoryRouter initialEntries={['/c/c1']}><Routes><Route path="/c/:id" element={<CollectionPage />} /></Routes></MemoryRouter>)
    expect(await screen.findByText('load_failed_title')).toBeTruthy()
    expect(screen.queryByText('collection_not_found')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByText('collection_not_found')).toBeTruthy()
    expect(api.fetchCollection).toHaveBeenCalledTimes(2)
  })

  it('my builds: a failed bookmarks tab offers a retry instead of looking empty', async () => {
    api.fetchMyBuilds.mockResolvedValue({ data: [], error: null })
    api.fetchMyBookmarkedBuilds.mockResolvedValueOnce({ data: [], error: 'Failed to fetch' }).mockResolvedValueOnce({ data: [], error: null })
    render(<MemoryRouter initialEntries={['/my-builds?tab=bookmarked']}><MyBuildsPage /></MemoryRouter>)
    expect(await screen.findByText('lib_load_error')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    await waitFor(() => expect(api.fetchMyBookmarkedBuilds).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText('lib_load_error')).toBeNull())
  })

  it('build page: a failed request offers a retry instead of "does not exist"', async () => {
    api.fetchBuildById.mockResolvedValue(failed)
    const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/build/b1']} />)
    expect(await screen.findByText('load_failed_title')).toBeTruthy()
    expect(screen.queryByText('build_detail_not_found')).toBeNull()
    api.fetchBuildById.mockResolvedValue({ data: null, error: null })
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByText('build_detail_not_found')).toBeTruthy()
  })

  it('build page: a comment that fails keeps the text and says so', async () => {
    const build = {
      id: 'b1', name: 'Fire Iop', slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'public',
      like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 0, created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z', user_id: 'author', fork_of: null, profiles: { username: 'author', display_name: null, avatar_url: null },
      snapshot: { v: 1, c: 'iop', l: 200, a: [0, 0, 0, 0, 0, 0], s: 0, e: [] }, game_version: '3.8.0.0',
    }
    api.fetchBuildById.mockResolvedValue({ data: build, error: null })
    api.postComment.mockResolvedValue({ error: 'Failed to fetch' })
    const Stub = createRoutesStub([{ path: '/build/:id', Component: BuildDetailPage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/build/b1']} />)
    const box = await screen.findByPlaceholderText('build_comment_placeholder')
    fireEvent.change(box, { target: { value: 'Nice build' } })
    fireEvent.click(screen.getByRole('button', { name: 'build_detail_comment_submit' }))
    expect(await screen.findByText('build_comment_error')).toBeTruthy()
    expect((box as HTMLTextAreaElement).value).toBe('Nice build')
  })

  it('profile page: a failed request offers a retry instead of "user not found"', async () => {
    api.fetchProfileByUsername.mockResolvedValue(failed)
    const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/u/someone']} />)
    expect(await screen.findByText('load_failed_title')).toBeTruthy()
    expect(screen.queryByText('profile_not_found')).toBeNull()
    api.fetchProfileByUsername.mockResolvedValue({ data: null, error: null })
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByText('profile_not_found')).toBeTruthy()
  })
})
