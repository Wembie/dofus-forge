// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import { createRoutesStub } from 'react-router'
import '@/test/i18n.ts'
import { useAuthStore } from '@/store/authStore.ts'

const api = vi.hoisted(() => ({
  fetchProfileByUsername: vi.fn(),
  fetchProfileSummary: vi.fn(),
  fetchPublicBuilds: vi.fn(),
  fetchUserCollections: vi.fn(),
}))
const quota = vi.hoisted(() => ({ fetchMyBuildBreakdown: vi.fn() }))
vi.mock('@/features/builds/api.ts', async original => ({ ...await original<typeof import('@/features/builds/api.ts')>(), ...api }))
vi.mock('@/features/profile/buildQuota.ts', async original => ({ ...await original<typeof import('@/features/profile/buildQuota.ts')>(), ...quota }))
vi.mock('@/features/builds/useIsFollowing.ts', () => ({ useIsFollowing: () => [false, () => {}] }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))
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
    expect(card.getByRole('link', { name: /profile_owner_manage/ }).getAttribute('href')).toMatch(/\/my-builds$/)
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
