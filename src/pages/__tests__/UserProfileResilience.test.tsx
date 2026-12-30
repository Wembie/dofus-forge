// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRoutesStub, Link, Outlet } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'

const api = vi.hoisted(() => ({
  fetchProfileByUsername: vi.fn(),
  fetchProfileSummary: vi.fn(),
  fetchPublicBuilds: vi.fn(),
  fetchUserCollections: vi.fn(),
  fetchPinnedBuild: vi.fn(),
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
}))
const follow = vi.hoisted(() => ({ value: false as boolean | null, set: vi.fn() }))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/features/builds/useIsFollowing.ts', () => ({ useIsFollowing: () => [follow.value, follow.set] }))
vi.mock('@/features/builds/BuildCard.tsx', () => ({ BuildCard: ({ build }: { build: { name: string } }) => <p>{build.name}</p> }))
vi.mock('@/features/profile/OwnerBuildBreakdown.tsx', () => ({ OwnerBuildBreakdown: () => null }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/features/builds/BuildEquipmentPreview.tsx', () => ({ BuildEquipmentPreview: () => null }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))

const { default: UserProfilePage, loader } = await import('../UserProfilePage.tsx')

const profile = (id: string, username: string, extra: object = {}) => ({
  id, username, display_name: null, avatar_url: null, banner_url: null, bio: null,
  created_at: '2026-01-10T00:00:00Z', followers_count: 7, following_count: 2, pinned_build_id: null, ...extra,
})
const summary = (buildCount: number) => ({
  stats: { buildCount, likeCount: 12 }, commentCount: 4, viewCount: 30, remixCount: 2, ranks: [],
  loginStreakBest: 0, exclusiveAvatarSlug: null, exclusiveBannerSlug: null, frameMode: 'auto', frameCosmeticId: null, combined: true,
})
const card = (id: string, name: string, userId: string) => ({
  id, name, slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'public', is_featured: false,
  like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 0, created_at: '2026-12-01T00:00:00Z',
  game_version: '3.8.0.0', user_id: userId, fork_of: null, profiles: { username: 'x', display_name: null, avatar_url: null }, build_tags: [],
})

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset()
  follow.value = false
  follow.set.mockReset()
  api.fetchProfileByUsername.mockResolvedValue({ data: profile('owner', 'tinta'), error: null })
  api.fetchProfileSummary.mockResolvedValue(summary(1))
  api.fetchPublicBuilds.mockResolvedValue({ data: [], count: 0, error: null })
  api.fetchUserCollections.mockResolvedValue({ data: [] })
  useAuthStore.setState({ session: null, loading: false })
})
afterEach(cleanup)

describe('prerendered profile', () => {
  it('leaves collections to the browser, which loads the current ones', async () => {
    const collection = { id: 'c1', name: 'Koli sets', description: null, is_public: true, user_id: 'owner', build_count: 2, covers: [], created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z' }
    api.fetchUserCollections.mockResolvedValue({ data: [collection] })
    const seed = await loader({ params: { username: 'tinta' } } as never)
    expect(seed.profile).toMatchObject({ username: 'tinta' })
    expect(JSON.stringify(seed)).not.toContain('Koli sets')

    const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => seed }])
    render(<Stub initialEntries={['/u/tinta']} />)
    await waitFor(() => expect(api.fetchUserCollections).toHaveBeenCalled())
    fireEvent.click(await screen.findByRole('button', { name: /account_all_collections/ }))
    expect(await screen.findByText('Koli sets')).toBeTruthy()
  })

  it('replaces the builds of the last deploy with the current ones, once', async () => {
    let answer: (v: unknown) => void = () => {}
    api.fetchPublicBuilds.mockReturnValue(new Promise(r => { answer = r }))
    const seed = {
      profile: profile('owner', 'tinta'), summary: summary(1), builds: [card('b1', 'Seeded build', 'owner')], total: 1, pinned: null,
    }
    const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => seed }])
    render(<Stub initialEntries={['/u/tinta']} />)
    expect(await screen.findByText('Seeded build')).toBeTruthy()
    // The refresh hands back a new object for the same profile.
    await waitFor(() => expect(api.fetchProfileByUsername).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(api.fetchProfileSummary).toHaveBeenCalled())
    await act(async () => { await new Promise(r => setTimeout(r, 20)) })
    // The old cards stay on screen until the answer arrives.
    expect(screen.getByText('Seeded build')).toBeTruthy()
    await act(async () => { answer({ data: [card('b2', 'New build', 'owner')], count: 1, error: null }) })
    expect(await screen.findByText('New build')).toBeTruthy()
    expect(screen.queryByText('Seeded build')).toBeNull()
    expect(api.fetchPublicBuilds).toHaveBeenCalledTimes(1)
  })

  it('keeps the builds of the last deploy when the refresh fails', async () => {
    api.fetchPublicBuilds.mockResolvedValue({ data: [], count: null, error: 'offline' })
    const seed = {
      profile: profile('owner', 'tinta'), summary: summary(1), builds: [card('b1', 'Seeded build', 'owner')], total: 1, pinned: null,
    }
    const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => seed }])
    render(<Stub initialEntries={['/u/tinta']} />)
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalled())
    await act(async () => { await new Promise(r => setTimeout(r, 20)) })
    expect(screen.getByText('Seeded build')).toBeTruthy()
  })
})

describe('switching profiles', () => {
  it('never shows the previous player\'s builds and counts while the next one loads', async () => {
    api.fetchProfileByUsername.mockImplementation(async (name: string) => (name === 'tinta'
      ? { data: profile('owner', 'tinta', { followers_count: 41 }), error: null }
      : new Promise(() => {})))
    api.fetchPublicBuilds.mockResolvedValue({ data: [card('b1', 'Tinta build', 'owner')], count: 1, error: null })
    const Layout = () => <><Link to="/u/mineral">next</Link><Outlet /></>
    const Stub = createRoutesStub([{
      path: '/', Component: Layout, HydrateFallback: () => null,
      children: [{ path: 'u/:username', Component: UserProfilePage, loader: () => null }],
    }])
    render(<Stub initialEntries={['/u/tinta']} />)
    expect(await screen.findByText('Tinta build')).toBeTruthy()
    expect(screen.getByText('41')).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'next' }))
    expect(await screen.findByText('auth_loading')).toBeTruthy()
    expect(screen.queryByText('Tinta build')).toBeNull()
    expect(screen.queryByText('41')).toBeNull()
  })

  it('loads the builds again after the profile itself is reloaded', async () => {
    api.fetchProfileByUsername.mockResolvedValueOnce({ data: null, error: 'offline' })
    const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/u/tinta']} />)
    fireEvent.click(await screen.findByRole('button', { name: 'explore_retry' }))
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalledTimes(1))
  })
})

describe('follow button', () => {
  it('stays disabled until the follow state is known', async () => {
    useAuthStore.setState({ session: { user: { id: 'visitor' } } as never, loading: false })
    follow.value = null
    const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/u/tinta']} />)
    const button = await screen.findByRole('button', { name: /profile_follow/ })
    expect((button as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(button)
    expect(api.followUser).not.toHaveBeenCalled()
  })

  it('sends one request per toggle and disables the button while it is pending', async () => {
    useAuthStore.setState({ session: { user: { id: 'visitor' } } as never, loading: false })
    let release: (v: unknown) => void = () => {}
    api.followUser.mockReturnValue(new Promise(r => { release = r }))
    const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => null }])
    render(<Stub initialEntries={['/u/tinta']} />)
    const button = await screen.findByRole('button', { name: /profile_follow/ }) as HTMLButtonElement
    fireEvent.click(button)
    fireEvent.click(button)
    expect(api.followUser).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(button.disabled).toBe(true))
    await act(async () => { release({ error: null }) })
    await waitFor(() => expect(button.disabled).toBe(false))
    expect(follow.set).toHaveBeenCalledWith(true)
  })
})
