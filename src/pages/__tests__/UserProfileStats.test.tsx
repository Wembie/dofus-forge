// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createRoutesStub } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'

const api = vi.hoisted(() => ({
  fetchProfileByUsername: vi.fn(),
  fetchProfileSummary: vi.fn(),
  fetchPublicBuilds: vi.fn(),
  fetchUserCollections: vi.fn(),
  fetchPinnedBuild: vi.fn(),
}))
const quota = vi.hoisted(() => ({ fetchMyBuildBreakdown: vi.fn() }))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/features/profile/buildQuota.ts', async original => ({ ...await original<typeof import('@/features/profile/buildQuota.ts')>(), ...quota }))
vi.mock('@/features/builds/useIsFollowing.ts', () => ({ useIsFollowing: () => [false, () => {}] }))
vi.mock('@/features/builds/BuildCard.tsx', () => ({ BuildCard: ({ build }: { build: { name: string } }) => <p>{build.name}</p> }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
vi.mock('@/features/builds/BuildEquipmentPreview.tsx', () => ({ BuildEquipmentPreview: () => null }))
vi.mock('@/data/useLoadGameData.ts', () => ({ useLoadGameData: () => {} }))

const UserProfilePage = (await import('../UserProfilePage.tsx')).default

const profile = {
  id: 'owner', username: 'tinta', display_name: null, avatar_url: null, banner_url: null, bio: null,
  created_at: '2026-01-10T00:00:00Z', followers_count: 0, following_count: 0, pinned_build_id: null,
}
const summary = (extra: object = {}) => ({
  stats: { buildCount: 3, likeCount: 12 }, commentCount: 4, viewCount: 25300, remixCount: 2, ranks: [],
  loginStreakBest: 0, exclusiveAvatarSlug: null, exclusiveBannerSlug: null, frameMode: 'auto', frameCosmeticId: null, combined: true,
  ...extra,
})

function renderProfile() {
  const Stub = createRoutesStub([{ path: '/u/:username', Component: UserProfilePage, HydrateFallback: () => null, loader: () => null }])
  return render(<Stub initialEntries={['/u/tinta']} />)
}

const metrics = async () => within(await screen.findByRole('region', { name: 'account_counts' }))

beforeEach(() => {
  for (const fn of [...Object.values(api), ...Object.values(quota)]) fn.mockReset()
  api.fetchProfileByUsername.mockResolvedValue({ data: profile, error: null })
  api.fetchProfileSummary.mockResolvedValue(summary())
  api.fetchPublicBuilds.mockResolvedValue({ data: [], count: 0, error: null })
  api.fetchUserCollections.mockResolvedValue({ data: [] })
  quota.fetchMyBuildBreakdown.mockResolvedValue({ public: 3, unlisted: 1, private: 2, quota: { used: 6, limit: 51, base_limit: 50, streak_bonus: 1, active_streak: 7 } })
})
afterEach(cleanup)

describe('profile stats', () => {
  it('a visitor sees views and remixes received, never the owner breakdown', async () => {
    useAuthStore.setState({ session: { user: { id: 'visitor' } } as never, loading: false })
    renderProfile()
    const grid = await metrics()
    await waitFor(() => expect(grid.getByText('profile_views_received')).toBeTruthy())
    expect(grid.getByText('profile_remixes_received')).toBeTruthy()
    expect(grid.getByTitle('25300').textContent).not.toBe('25300')
    expect(grid.getByText('12')).toBeTruthy()
    expect(screen.queryByText('profile_owner_title')).toBeNull()
    expect(quota.fetchMyBuildBreakdown).not.toHaveBeenCalled()
  })

  it('lists the public builds newest first', async () => {
    useAuthStore.setState({ session: null, loading: false })
    renderProfile()
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalled())
    expect(api.fetchPublicBuilds).toHaveBeenCalledWith(expect.objectContaining({ userId: 'owner', sort: 'recent', page: 0 }))
  })

  it('re-sorts the public builds, and a slow older order never overwrites the new one', async () => {
    useAuthStore.setState({ session: null, loading: false })
    const card = (id: string, name: string) => ({
      id, name, slug: null, class_slug: 'iop', gender: 'male', level: 200, visibility: 'public', is_featured: false,
      like_count: 0, avg_rating: 0, rating_count: 0, view_count: 0, comment_count: 0, created_at: '2026-12-01T00:00:00Z',
      game_version: '3.8.0.0', user_id: 'owner', fork_of: null, profiles: { username: 'tinta', display_name: null, avatar_url: null }, build_tags: [],
    })
    let releaseSlow: (v: unknown) => void = () => {}
    api.fetchPublicBuilds.mockImplementation(async ({ sort }: { sort: string }) => {
      if (sort === 'recent') return { data: [card('b1', 'Newest build'), card('b2', 'Older build')], count: 2, error: null }
      if (sort === 'likes') return new Promise(resolve => { releaseSlow = resolve })
      return { data: [card('b3', 'Most viewed build')], count: 2, error: null }
    })
    renderProfile()
    const select = await screen.findByRole('combobox', { name: 'lib_sort' })
    expect(await screen.findByText('Newest build')).toBeTruthy()
    fireEvent.change(select, { target: { value: 'likes' } })
    fireEvent.change(select, { target: { value: 'views' } })
    expect(await screen.findByText('Most viewed build')).toBeTruthy()
    releaseSlow({ data: [card('b9', 'Stale liked build')], count: 2, error: null })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(screen.queryByText('Stale liked build')).toBeNull()
    expect(api.fetchPublicBuilds).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'views', page: 0 }))
  })

  it('hides the order control when there is nothing to sort', async () => {
    useAuthStore.setState({ session: null, loading: false })
    renderProfile()
    await waitFor(() => expect(api.fetchPublicBuilds).toHaveBeenCalled())
    expect(screen.queryByRole('combobox', { name: 'lib_sort' })).toBeNull()
  })

  it('hides views and remixes until the server returns them', async () => {
    useAuthStore.setState({ session: null, loading: false })
    api.fetchProfileSummary.mockResolvedValue(summary({ viewCount: null, remixCount: null }))
    renderProfile()
    const grid = await metrics()
    await waitFor(() => expect(grid.getByText('12')).toBeTruthy())
    expect(grid.queryByText('profile_views_received')).toBeNull()
    expect(grid.queryByText('profile_remixes_received')).toBeNull()
    expect(grid.getByText('profile_public_builds')).toBeTruthy()
  })

  it('the owner sees every build by visibility and the quota', async () => {
    useAuthStore.setState({ session: { user: { id: 'owner' } } as never, loading: false })
    renderProfile()
    const card = within(await screen.findByRole('region', { name: 'profile_owner_title' }))
    const value = (label: string) => card.getByText(label).parentElement?.querySelector('dd')?.textContent
    expect(value('profile_owner_total')).toBe('6')
    expect(value('profile_owner_public')).toBe('3')
    expect(value('profile_owner_unlisted')).toBe('1')
    expect(value('profile_owner_private')).toBe('2')
    expect(card.getByText('streak_build_capacity')).toBeTruthy()
    expect(card.getByRole('link', { name: /profile_owner_manage/ }).getAttribute('href')).toBe('/es/my-builds')
  })

  it('the owner card stays hidden when the breakdown is unavailable', async () => {
    useAuthStore.setState({ session: { user: { id: 'owner' } } as never, loading: false })
    quota.fetchMyBuildBreakdown.mockResolvedValue(null)
    renderProfile()
    await metrics()
    await waitFor(() => expect(quota.fetchMyBuildBreakdown).toHaveBeenCalled())
    expect(screen.queryByText('profile_owner_title')).toBeNull()
  })
})

describe('pinned build', () => {
  const pinnedCard = { id: 'b9', name: 'Stream Cra', class_slug: 'cra', visibility: 'unlisted', level: 200, created_at: '2026-12-01T00:00:00Z', avg_rating: 0, build_tags: [] }

  it('shows the pinned build above the tabs for every visitor', async () => {
    useAuthStore.setState({ session: null, loading: false })
    api.fetchProfileByUsername.mockResolvedValue({ data: { ...profile, pinned_build_id: 'b9' }, error: null })
    api.fetchPinnedBuild.mockResolvedValue(pinnedCard)
    renderProfile()
    const section = await screen.findByRole('region', { name: 'Stream Cra' })
    expect(within(section).getByText('profile_pinned_title')).toBeTruthy()
    expect(within(section).getByRole('link', { name: /pinned_open/ }).getAttribute('href')).toBe('/es/build/b9')
    // Visitors can copy the stuff link, but only the owner can unpin.
    expect(within(section).getByRole('button', { name: 'pinned_copy_link' })).toBeTruthy()
    expect(within(section).queryByRole('button', { name: 'pin_unpin' })).toBeNull()
    expect(api.fetchPinnedBuild).toHaveBeenCalledWith('b9', 'owner')
    expect(section.compareDocumentPosition(screen.getByRole('navigation', { name: 'account_public_identity' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows nothing when the pin is no longer visible', async () => {
    useAuthStore.setState({ session: null, loading: false })
    api.fetchProfileByUsername.mockResolvedValue({ data: { ...profile, pinned_build_id: 'b9' }, error: null })
    api.fetchPinnedBuild.mockResolvedValue(null)
    renderProfile()
    await waitFor(() => expect(api.fetchPinnedBuild).toHaveBeenCalled())
    await waitFor(() => expect(document.querySelector('.pinned-feature')).toBeNull())
    expect(screen.queryByText('profile_pinned_empty_owner')).toBeNull()
  })

  it('holds the pinned build\'s place while it loads, so the tabs do not move', async () => {
    useAuthStore.setState({ session: null, loading: false })
    let resolve: (card: typeof pinnedCard) => void = () => {}
    api.fetchProfileByUsername.mockResolvedValue({ data: { ...profile, pinned_build_id: 'b9' }, error: null })
    api.fetchPinnedBuild.mockReturnValue(new Promise(r => { resolve = r }))
    renderProfile()
    await waitFor(() => expect(document.querySelector('.pinned-feature.is-loading')).toBeTruthy())
    resolve(pinnedCard)
    expect(await screen.findByRole('region', { name: 'Stream Cra' })).toBeTruthy()
    expect(document.querySelector('.pinned-feature.is-loading')).toBeNull()
  })

  it('lets the owner copy the streamer link and unpin it from the profile', async () => {
    const updateProfile = vi.fn(async () => ({ error: null }))
    useAuthStore.setState({ session: { user: { id: 'owner' } } as never, loading: false, updateProfile })
    api.fetchProfileByUsername.mockResolvedValue({ data: { ...profile, pinned_build_id: 'b9' }, error: null })
    api.fetchPinnedBuild.mockResolvedValue(pinnedCard)
    renderProfile()
    const section = await screen.findByRole('region', { name: 'Stream Cra' })
    expect(within(section).getByRole('button', { name: 'pin_stream_copy' })).toBeTruthy()
    expect(within(section).getByText('pin_stream_hint')).toBeTruthy()
    fireEvent.click(within(section).getByRole('button', { name: 'pin_unpin' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Stream Cra' })).toBeNull())
    expect(updateProfile).toHaveBeenCalledWith({ pinned_build_id: null })
    expect(screen.getByText('profile_pinned_empty_owner')).toBeTruthy()
  })

  it('never asks for a pinned build when none is set, and tips the owner', async () => {
    useAuthStore.setState({ session: { user: { id: 'owner' } } as never, loading: false })
    renderProfile()
    expect(await screen.findByText('profile_pinned_empty_owner')).toBeTruthy()
    expect(api.fetchPinnedBuild).not.toHaveBeenCalled()
  })
})
