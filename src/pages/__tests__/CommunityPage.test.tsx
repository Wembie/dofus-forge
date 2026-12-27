// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import type { CommunityMember, CommunityWeek, CreatorEntry } from '@/features/community/api.ts'

const api = vi.hoisted(() => ({ fetchCommunityWeek: vi.fn(), searchCommunityProfiles: vi.fn(), listCommunityProfiles: vi.fn() }))
vi.mock('@/features/community/api.ts', async original => ({ ...await original<typeof import('@/features/community/api.ts')>(), ...api }))
vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/seo/useSeoMeta.ts', () => ({ usePageSeo: () => {} }))

const { CommunityPage } = await import('../CommunityPage.tsx')

const member = (username: string, extra: Partial<CommunityMember> = {}): CommunityMember => ({
  username, avatarUrl: null, exclusiveAvatarSlug: null, frameMode: 'auto', frameCosmeticId: null,
  bestStreak: 3, streak: 3, publicBuilds: 1, ...extra,
})
const creator = (username: string, score: number): CreatorEntry => ({
  ...member(username), score, views: score, likes: 0, ratings: 0, ratingPoints: 0, comments: 0, remixes: 0, activeDays: 0,
})
const week = (extra: Partial<CommunityWeek> = {}): CommunityWeek => ({ weekStart: '2026-12-21', creators: [], streaks: [], ...extra })
const renderPage = () => render(<MemoryRouter initialEntries={['/community']}><CommunityPage /></MemoryRouter>)

beforeEach(() => { for (const fn of Object.values(api)) fn.mockReset() })
afterEach(cleanup)

describe('CommunityPage', () => {
  it('exposes the podium in rank order and lists the rest below', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week({ creators: ['first', 'second', 'third', 'fourth'].map((u, i) => creator(u, 40 - i * 10)) }))
    renderPage()
    const podium = await screen.findByRole('list', { name: 'community_podium_label' })
    expect(within(podium).getAllByRole('link').map(a => a.textContent)).toEqual([
      expect.stringContaining('first'), expect.stringContaining('second'), expect.stringContaining('third'),
    ])
    expect(within(podium).getAllByRole('link')[0].getAttribute('href')).toMatch(/\/u\/first$/)
    fireEvent.click(screen.getByText('community_podium_activity'))
    expect(screen.getAllByText('community_views')).toHaveLength(3)
    expect(screen.getByRole('heading', { name: 'community_rest_title' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /fourth/ })).toBeTruthy()
  })

  it('puts one banner location behind the podium and keeps it across boards', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week({ creators: [creator('first', 9)], streaks: [] }))
    renderPage()
    const podium = await screen.findByRole('list', { name: 'community_podium_label' })
    const stage = podium.parentElement as HTMLElement
    const landscape = stage.style.getPropertyValue('--podium-landscape')
    expect(landscape).toMatch(/^url\('.*\/banners\/locations\/v1\/[a-z-]+\.webp'\)$/)
    fireEvent.click(screen.getByRole('button', { name: /community_board_streaks/ }))
    const empty = await screen.findByText('community_streaks_empty')
    expect((empty.closest('.community-stage') as HTMLElement).style.getPropertyValue('--podium-landscape')).toBe(landscape)
  })

  it('keeps open spots on the podium instead of hiding a lone leader', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week({ creators: [creator('solo', 5)] }))
    renderPage()
    expect(await screen.findByRole('link', { name: /solo/ })).toBeTruthy()
    expect(screen.getAllByText('community_spot_open')).toHaveLength(2)
  })

  it('says so when nobody has points, and switches to the streaks board', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week({ streaks: [member('daily', { streak: 9 })] }))
    renderPage()
    expect(await screen.findByText('community_podium_empty')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'community_show_streaks' }))
    expect(await screen.findByRole('link', { name: /daily/ })).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'community_board_streaks' }))
    expect(screen.queryByText('community_podium_activity')).toBeNull()
  })

  it('offers a retry when the boards fail to load', async () => {
    api.fetchCommunityWeek.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(week({ creators: [creator('back', 3)] }))
    renderPage()
    expect(await screen.findByText('load_failed_title')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByRole('link', { name: /back/ })).toBeTruthy()
    expect(api.fetchCommunityWeek).toHaveBeenCalledTimes(2)
  })

  it('searches players after 2 characters and links each to its profile', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week())
    api.searchCommunityProfiles.mockResolvedValue([member('tinta_ocra', { streak: 4 })])
    renderPage()
    await screen.findByText('community_podium_empty')
    const input = screen.getByRole('searchbox', { name: 'community_search_label' })
    fireEvent.change(input, { target: { value: 't' } })
    expect(screen.getByText('community_search_hint')).toBeTruthy()
    fireEvent.change(input, { target: { value: 'Tinta' } })
    const link = await screen.findByRole('link', { name: /tinta_ocra/ })
    expect(link.getAttribute('href')).toMatch(/\/u\/tinta_ocra$/)
    expect(api.searchCommunityProfiles).toHaveBeenCalledTimes(1)
    expect(api.searchCommunityProfiles.mock.calls[0][0]).toBe('tinta')
    fireEvent.click(screen.getByRole('button', { name: 'community_search_clear' }))
    await waitFor(() => expect(screen.getByText('community_podium_empty')).toBeTruthy())
  })

  it('tells a failed search apart from no results', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week())
    api.searchCommunityProfiles.mockRejectedValue(new Error('offline'))
    renderPage()
    await screen.findByText('community_podium_empty')
    fireEvent.change(screen.getByRole('searchbox', { name: 'community_search_label' }), { target: { value: 'zz' } })
    expect(await screen.findByText('community_search_error')).toBeTruthy()
    expect(screen.queryByText('community_search_empty')).toBeNull()
  })

  it('lists every player as a card, loads more and re-sorts from the first page', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week())
    const players = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ ...member(`player_${from + i}`), likes: i, joined: '2026-08-04T10:00:00Z', ranks: [] }))
    api.listCommunityProfiles
      .mockResolvedValueOnce({ total: 30, players: players(0, 24) })
      .mockResolvedValueOnce({ total: 30, players: players(24, 6) })
      .mockResolvedValueOnce({ total: 30, players: players(100, 24) })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'community_board_players' }))
    expect(await screen.findByRole('link', { name: /player_0\b/ })).toBeTruthy()
    expect(api.listCommunityProfiles.mock.calls[0].slice(0, 2)).toEqual(['builds', 0])
    fireEvent.click(screen.getByRole('button', { name: 'explore_load_more' }))
    expect(await screen.findByRole('link', { name: /player_29/ })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /player_/ })).toHaveLength(30)
    expect(screen.queryByRole('button', { name: 'explore_load_more' })).toBeNull()
    fireEvent.change(screen.getByRole('combobox', { name: 'lib_sort' }), { target: { value: 'newest' } })
    expect(await screen.findByRole('link', { name: /player_100/ })).toBeTruthy()
    expect(api.listCommunityProfiles.mock.calls[2].slice(0, 2)).toEqual(['newest', 0])
    expect(screen.queryByRole('link', { name: /player_29/ })).toBeNull()
  })

  it('shows a player\'s public rank on their card, with a count for any extra', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week())
    const rank = (name: string) => ({ name, description: '', icon: 'anvil', color: '#aabbcc', badgeStyle: 'standard' })
    api.listCommunityProfiles.mockResolvedValue({ total: 2, players: [
      { ...member('ranked'), likes: 0, joined: null, ranks: [rank('Cartographer'), rank('Founder')] },
      { ...member('plain'), likes: 0, joined: null, ranks: [] },
    ] })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'community_board_players' }))
    const ranked = await screen.findByRole('link', { name: /ranked/ })
    expect(within(ranked).getByText('Cartographer')).toBeTruthy()
    expect(within(ranked).getByText('+1').getAttribute('title')).toBe('Founder')
    expect(screen.getByRole('link', { name: /plain/ }).querySelector('.rank-badge')).toBeNull()
  })

  it('offers a retry when the players fail to load', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week())
    api.listCommunityProfiles.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ total: 1, players: [{ ...member('back_again'), likes: 0, joined: null, ranks: [] }] })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'community_board_players' }))
    fireEvent.click(await screen.findByRole('button', { name: 'explore_retry' }))
    expect(await screen.findByRole('link', { name: /back_again/ })).toBeTruthy()
  })

  it('says only public builds earn points on the creators board, not on the streaks one', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week({ creators: [creator('first', 9)] }))
    renderPage()
    expect(await screen.findByText('community_rule_public_only')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /community_board_streaks/ }))
    await screen.findByText('community_rule_streaks')
    expect(screen.queryByText('community_rule_public_only')).toBeNull()
  })

  it('links back to Explore', async () => {
    api.fetchCommunityWeek.mockResolvedValue(week())
    renderPage()
    expect((await screen.findByRole('link', { name: 'community_explore_link' })).getAttribute('href')).toMatch(/\/explore$/)
  })
})
