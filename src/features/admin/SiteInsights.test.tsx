// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { SiteInsights } from './SiteInsights.tsx'
import { parseSiteInsights, type InsightsRange, type SiteInsights as Insights } from './insightsApi.ts'

vi.setConfig({ testTimeout: 60_000 })
const SLOW = { timeout: 10_000 }
afterEach(cleanup)

const raw = (days: InsightsRange = 30) => ({
  generated_at: '2026-12-27T10:00:00Z', days,
  range: { start: '2026-11-28', end: '2026-12-27', previous_start: '2026-10-29' },
  totals: {
    signups: { current: 40, previous: 20 }, active: { current: 120, previous: 150 }, builds: { current: 60, previous: 60 },
    public_builds: { current: 25, previous: 0 }, forks: { current: 3, previous: 1 }, likes: { current: 300, previous: 200 },
    ratings: { current: 50, previous: 40 }, comments: { current: 22, previous: 30 }, follows: { current: 9, previous: 4 },
    bookmarks: { current: 15, previous: 10 }, forge_runs: { current: 500, previous: 400 }, reports: { current: 2, previous: 1 },
    avg_rating: { current: 4.25, previous: null }, views: { current: 1800, since: '2026-11-23' },
  },
  per_day: [
    { day: '2026-12-26', signups: 1, builds: 2, public_builds: 1, likes: 10, ratings: 2, comments: 1, forge_runs: 20, reports: 0, active: 30 },
    { day: '2026-12-27', signups: 3, builds: 4, public_builds: 2, likes: 12, ratings: 1, comments: 0, forge_runs: 25, reports: 1, active: 41 },
  ],
  seen: { accounts: 1000, today: 50, last_7: 200, last_30: 400, streaks_active: 80, streak_avg: 5.5, streak_best: 120,
    streak_bands: { '1_6': 60, '7_29': 15, '30_99': 4, '100': 1 } },
  funnel: { all: { accounts: 1000, with_build: 500, with_public: 200, with_feedback: 100 },
    range: { accounts: 40, with_build: 20, with_public: 8, with_feedback: 2 } },
  cohorts: [
    { week: '2026-11-02', size: 10, returned: 6, seen_7: 3, weeks: [5, 4, 3, 2, 2, 1, 1] },
    { week: '2026-12-21', size: 4, returned: 1, seen_7: 4, weeks: [] },
  ],
  top_liked: [{ id: 'b-1', name: 'Cra Terre', slug: 'cra-terre', class_slug: 'cra', username: 'alba', count: 42, like_count: 90, view_count: 999, avg_rating: 4.5, rating_count: 12 }],
  top_viewed: [],
  top_creators: [{ username: 'alba', display_name: 'Alba', likes: 42, ratings: 12, comments: 5, builds: 2 }],
  composition: {
    classes: [{ key: 'cra', all: 300, range: 20 }, { key: 'iop', all: 100, range: 5 }],
    levels: [{ key: '150_199', all: 50, range: 2 }, { key: '200', all: 350, range: 23 }],
    game_versions: [{ key: '3.7.0.0', all: 400, range: 25 }],
    genders: [{ key: 'female', all: 150, range: 10 }, { key: 'male', all: 250, range: 15 }],
    providers: [{ key: 'google', all: 600, range: 30 }, { key: 'email', all: 400, range: 10 }],
  },
  forge: { all_time_runs: 12345, all_time_finished: 9000, runs: 500, signed_in: 300, players: 120, finished: 400, all_met: 300, transcendence: 100, median_seconds: 42.5,
    intensities: { quick: 250, standard: 200, master: 40, eternal: 10 } },
  moderation: { open_builds: 2, open_comments: 0, new: 2, reviewed: 1, median_review_hours: 5.25,
    reasons: { spam: 1, other: 1 }, hidden_builds: 3 },
})
const parsed = (days: InsightsRange = 30): Insights => parseSiteInsights(raw(days))
const pct = (v: number) => new Intl.NumberFormat('es', { style: 'percent', maximumFractionDigits: 0 }).format(v)
const tile = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement

function show(fetcher: ReturnType<typeof vi.fn>) {
  render(<MemoryRouter><SiteInsights fetcher={fetcher as never} /></MemoryRouter>)
}

describe('site insights parsing', () => {
  it('keeps valid figures and drops malformed ones', () => {
    const p = parseSiteInsights({
      ...raw(),
      days: 12,
      totals: { ...raw().totals, likes: { current: -4, previous: 2.5 }, avg_rating: { current: 'x', previous: 3 } },
      per_day: [{ day: 'soon', likes: 1 }, { day: '2026-12-27', likes: 3, active: -1 }],
      cohorts: [{ week: 'nope', size: 1 }, { week: '2026-12-21', size: 4, returned: 1, seen_7: 2, weeks: [1, -2, 'x'] }],
      top_liked: [{ id: 'b-1', name: '' }, { id: 'b-2', name: 'Ok', count: 2, avg_rating: '4.10' }],
      top_creators: [{ username: '' }, { username: 'bo', display_name: '  ', likes: 1 }],
      composition: { classes: [{ key: '', all: 2 }, { key: 'cra', all: 2, range: 'x' }] },
      forge: { runs: 3, median_seconds: -1, intensities: { quick: 2, master: 'many' } },
      moderation: { median_review_hours: null, reasons: { spam: 2 } },
    })
    expect(p.days).toBe(30)
    expect(p.totals.likes).toEqual({ current: 0, previous: 0 })
    expect(p.avgRating).toEqual({ current: null, previous: 3 })
    expect(p.perDay).toEqual([{ day: '2026-12-27', likes: 3, active: 0, signups: 0, builds: 0, public_builds: 0, ratings: 0, comments: 0, forge_runs: 0, reports: 0 }])
    expect(p.cohorts).toEqual([{ week: '2026-12-21', size: 4, returned: 1, seen7: 2, weeks: [1, 0, 0] }])
    expect(p.topLiked).toEqual([{ id: 'b-2', name: 'Ok', classSlug: '', username: null, count: 2, likeCount: 0, viewCount: 0, avgRating: 4.1, ratingCount: 0 }])
    expect(p.topCreators).toEqual([{ username: 'bo', displayName: null, likes: 1, ratings: 0, comments: 0, builds: 0 }])
    expect(p.composition.classes).toEqual([{ key: 'cra', all: 2, range: 0 }])
    expect(p.composition.providers).toEqual([])
    expect(p.forge).toMatchObject({ runs: 3, medianSeconds: null, intensities: { quick: 2, master: 0 } })
    expect(p.moderation).toMatchObject({ medianReviewHours: null, reasons: { spam: 2 }, openBuilds: 0 })
  })
  it('survives an empty answer', () => {
    const p = parseSiteInsights(null)
    expect(p).toMatchObject({ days: 30, perDay: [], cohorts: [], topLiked: [], topCreators: [], range: { start: null, end: null } })
    expect(p.totals.signups).toEqual({ current: 0, previous: 0 })
    expect(p.funnel.all).toEqual({ accounts: 0, with_build: 0, with_public: 0, with_feedback: 0 })
  })
})

describe('site insights panel', () => {
  it('shows the totals with their change against the previous span', async () => {
    const fetcher = vi.fn().mockResolvedValue(parsed())
    show(fetcher)
    await screen.findByText('admin_insights_total_signups', { selector: 'dt' }, SLOW)
    expect(fetcher).toHaveBeenCalledWith(30)
    expect(tile('admin_insights_total_signups')?.querySelector('dd')?.textContent).toBe('40')
    expect(tile('admin_insights_total_signups')?.querySelector('small')?.dataset.trend).toBe('up')
    expect(tile('admin_insights_total_active')?.querySelector('small')?.dataset.trend).toBe('down')
    expect(tile('admin_insights_total_builds')?.querySelector('small')?.textContent).toBe('admin_insights_delta_flat')
    expect(tile('admin_insights_total_public_builds')?.querySelector('small')?.textContent).toBe('admin_insights_delta_new')
    expect(tile('admin_insights_views')?.querySelector('dd')?.textContent).toBe(new Intl.NumberFormat('es').format(1800))
  })

  it('says from which day the most viewed table counts, since views are kept per week', async () => {
    show(vi.fn().mockResolvedValue(parsed()))
    const table = await screen.findByRole('region', { name: 'admin_insights_top_viewed' }, SLOW)
    expect(within(table).getByText('admin_insights_views_since')).toBeTruthy()
  })

  it('switches the range and refetches', async () => {
    const fetcher = vi.fn((days: InsightsRange) => Promise.resolve(parsed(days)))
    show(fetcher)
    await screen.findByText('admin_insights_total_signups', { selector: 'dt' }, SLOW)
    const group = screen.getByRole('group', { name: 'admin_insights_range' })
    const buttons = within(group).getAllByRole('button')
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false'])
    fireEvent.click(buttons[2])
    await waitFor(() => expect(fetcher).toHaveBeenLastCalledWith(90))
    await waitFor(() => expect(buttons[2].getAttribute('aria-pressed')).toBe('true'))
  })

  it('drops a slow answer for an older range', async () => {
    let resolveOld: (value: Insights) => void = () => {}
    const fetcher = vi.fn((days: InsightsRange) => days === 30
      ? new Promise<Insights>(resolve => { resolveOld = resolve })
      : Promise.resolve({ ...parsed(7), totals: { ...parsed(7).totals, signups: { current: 7, previous: 7 } } }))
    show(fetcher)
    fireEvent.click(within(screen.getByRole('group', { name: 'admin_insights_range' })).getAllByRole('button')[0])
    await waitFor(() => expect(tile('admin_insights_total_signups')?.querySelector('dd')?.textContent).toBe('7'), SLOW)
    resolveOld(parsed(30))
    await new Promise(r => setTimeout(r, 20))
    expect(tile('admin_insights_total_signups')?.querySelector('dd')?.textContent).toBe('7')
  })

  it('renders the trend with one labelled bar per day and switches the metric', async () => {
    show(vi.fn().mockResolvedValue(parsed()))
    const trend = await screen.findByRole('region', { name: 'admin_insights_trend' }, SLOW)
    expect(within(trend).getAllByRole('listitem')).toHaveLength(2)
    expect(within(trend).getAllByText('admin_insights_day_label')).toHaveLength(2)
    fireEvent.change(within(trend).getByRole('combobox'), { target: { value: 'likes' } })
    expect((within(trend).getByRole('combobox') as HTMLSelectElement).value).toBe('likes')
  })

  it('renders the funnel, cohorts, tops, composition, Forge and moderation', async () => {
    show(vi.fn().mockResolvedValue(parsed()))
    const funnel = await screen.findByRole('region', { name: 'admin_insights_funnel' }, SLOW)
    expect(within(funnel).getAllByText('admin_insights_funnel_with_feedback')).toHaveLength(2)
    expect(within(funnel).getAllByText('admin_insights_funnel_step')).toHaveLength(6)

    const cohorts = screen.getByRole('region', { name: 'admin_insights_cohorts' })
    const rows = within(cohorts).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(within(rows[0]).getAllByRole('columnheader')).toHaveLength(11)
    expect(within(rows[1]).getAllByRole('cell')[1].textContent).toContain(pct(0.6))
    expect(within(rows[2]).getAllByLabelText('admin_insights_not_yet')).toHaveLength(7)

    const liked = screen.getByRole('region', { name: 'admin_insights_top_liked' })
    expect(within(liked).getByRole('link', { name: 'Cra Terre' }).getAttribute('href')).toBe('/es/build/b-1')
    expect(within(screen.getByRole('region', { name: 'admin_insights_top_viewed' })).getByText('admin_insights_empty')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'admin_insights_top_creators' })).getByRole('link', { name: 'alba' }).getAttribute('href')).toBe('/es/u/alba')

    const comp = screen.getByRole('region', { name: 'admin_insights_composition' })
    expect(within(comp).getByText('admin_insights_provider_google')).toBeTruthy()
    expect(within(comp).getByText('admin_insights_gender_female')).toBeTruthy()
    expect(within(comp).getByText('3.7.0.0')).toBeTruthy()

    const forge = screen.getByRole('region', { name: 'admin_insights_forge' })
    expect(within(forge).getByText('optimizer_intensity_eternal')).toBeTruthy()
    expect(within(forge).getByText('admin_insights_forge_all_time', { selector: 'dt' }).nextElementSibling?.textContent).toBe(new Intl.NumberFormat('es').format(12345))
    expect(within(forge).getByText('admin_insights_forge_all_time_finished', { selector: 'dt' }).nextElementSibling?.textContent).toBe(new Intl.NumberFormat('es').format(9000))
    expect(within(forge).getByText('admin_insights_forge_finished', { selector: 'dt' }).nextElementSibling?.textContent).toBe(pct(0.8))

    const mod = screen.getByRole('region', { name: 'admin_insights_moderation' })
    expect(within(mod).getByText('admin_insights_mod_open_builds', { selector: 'dt' }).parentElement?.dataset.alert).toBe('true')
    expect(within(mod).getByText('admin_insights_mod_open_comments', { selector: 'dt' }).parentElement?.dataset.alert).toBeUndefined()
    expect(screen.getByText('admin_insights_not_measured')).toBeTruthy()
  })

  it('shows an error with a retry that refetches', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('SITE_INSIGHTS_UNAVAILABLE')).mockResolvedValue(parsed())
    show(fetcher)
    const alert = await screen.findByRole('alert', {}, SLOW)
    fireEvent.click(within(alert).getByRole('button', { name: 'admin_insights_retry' }))
    await screen.findByText('admin_insights_total_signups', { selector: 'dt' }, SLOW)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})
