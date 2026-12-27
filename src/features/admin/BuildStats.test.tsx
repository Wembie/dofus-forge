// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { BuildStats } from './BuildStats.tsx'
import { parseBuildStats, type BuildStats as Stats, type BuildStatsCreator } from './buildStatsApi.ts'

vi.setConfig({ testTimeout: 60_000 })
const SLOW = { timeout: 10_000 }
afterEach(() => { cleanup(); vi.useRealTimers() })

const creator = (username: string, extra: Partial<BuildStatsCreator> = {}): BuildStatsCreator => ({
  username, displayName: null, total: 3, public: 1, unlisted: 1, private: 1, lastCreatedAt: '2026-12-20T10:00:00Z', quotaLimit: 50, ...extra,
})
const stats = (creators: BuildStatsCreator[], extra: Partial<Stats> = {}): Stats => ({
  totals: {
    total: 120, public: 70, unlisted: 20, private: 30, creators: 40, accounts: 200, avgPerCreator: 3,
    last7: { total: 9, public: 5, unlisted: 1, private: 3 }, last30: { total: 31, public: 20, unlisted: 4, private: 7 },
  },
  byClass: [{ classSlug: 'cra', total: 50, public: 30, unlisted: 10, private: 10 }, { classSlug: 'iop', total: 20, public: 20, unlisted: 0, private: 0 }],
  perDay: [{ day: '2026-12-26', count: 2 }, { day: '2026-12-27', count: 5 }],
  sort: 'total', rowTotal: creators.length, creators, ...extra,
})
const tile = (label: string) => screen.getByText(label, { selector: 'dt' }).parentElement?.querySelector('dd')?.textContent

function show(fetcher: ReturnType<typeof vi.fn>) {
  render(<MemoryRouter><BuildStats fetcher={fetcher as never} /></MemoryRouter>)
}

describe('build stats parsing', () => {
  it('keeps valid figures and rows and drops malformed ones', () => {
    const parsed = parseBuildStats({
      totals: { builds: 12, public: 5, unlisted: -2, private: 4.5, creators: 3, accounts: 9, avg_per_creator: 4,
        last_7: { total: 2, public: 1, unlisted: 0, private: 1 }, last_30: 'nope' },
      by_class: [{ class_slug: 'cra', total: 7, public: 3, unlisted: 2, private: 2 }, { class_slug: '', total: 1 }],
      per_day: [{ day: '2026-12-27', count: 3 }, { day: 'soon', count: 1 }],
      sort: 'recent', row_total: 2,
      creators: [
        { username: 'alba', display_name: 'Alba', total: 3, public: 1, unlisted: 1, private: 1, last_created_at: '2026-12-20T00:00:00Z', quota_limit: 50, quota_unlimited: false },
        { username: 'rich', display_name: ' ', total: 80, public: 80, unlisted: 0, private: 0, last_created_at: 'x', quota_limit: null, quota_unlimited: true },
        { username: '' },
      ],
    })
    expect(parsed.totals).toMatchObject({ total: 12, public: 5, unlisted: 0, private: 0, creators: 3, accounts: 9, avgPerCreator: 4,
      last7: { total: 2, public: 1, unlisted: 0, private: 1 }, last30: { total: 0, public: 0, unlisted: 0, private: 0 } })
    expect(parsed.byClass).toEqual([{ classSlug: 'cra', total: 7, public: 3, unlisted: 2, private: 2 }])
    expect(parsed.perDay).toEqual([{ day: '2026-12-27', count: 3 }])
    expect(parsed).toMatchObject({ sort: 'recent', rowTotal: 2 })
    expect(parsed.creators).toEqual([
      { username: 'alba', displayName: 'Alba', total: 3, public: 1, unlisted: 1, private: 1, lastCreatedAt: '2026-12-20T00:00:00Z', quotaLimit: 50 },
      { username: 'rich', displayName: null, total: 80, public: 80, unlisted: 0, private: 0, lastCreatedAt: null, quotaLimit: null },
    ])
  })
  it('survives an empty or unexpected answer', () => {
    expect(parseBuildStats(null)).toMatchObject({ totals: { total: 0, avgPerCreator: 0 }, byClass: [], perDay: [], creators: [], sort: 'total', rowTotal: 0 })
    expect(parseBuildStats({ sort: 'name', totals: { avg_per_creator: -1 }, creators: [{ username: 'a', quota_limit: '9' }] }))
      .toMatchObject({ sort: 'total', totals: { avgPerCreator: 0 }, creators: [{ username: 'a', quotaLimit: undefined, total: 0 }] })
  })
})

describe('build stats section', () => {
  it('shows the totals, classes, days and creators with profile links', async () => {
    const fetcher = vi.fn().mockResolvedValue(stats([creator('alba', { displayName: 'Alba la Cra' }), creator('rich', { total: 80, public: 80, unlisted: 0, private: 0, quotaLimit: null })]))
    show(fetcher)
    await screen.findByText('admin_build_stats_total', { selector: 'dt' })
    expect(tile('admin_build_stats_total')).toBe('120')
    expect(tile('admin_build_stats_public')).toBe('70')
    expect(tile('admin_build_stats_unlisted')).toBe('20')
    expect(tile('admin_build_stats_private')).toBe('30')
    expect(tile('admin_build_stats_creators')).toBe('40')
    expect(tile('admin_build_stats_last_7')).toBe('9')
    expect(tile('admin_build_stats_last_30')).toBe('31')
    expect(screen.getByText('Ocra')).toBeTruthy()
    expect(screen.getByText('50')).toBeTruthy()
    expect(screen.getAllByRole('listitem').filter(li => li.closest('.build-stats-days'))).toHaveLength(2)
    const table = screen.getByRole('table')
    expect(within(table).getByRole('link', { name: 'alba' }).getAttribute('href')).toBe('/es/u/alba')
    expect(within(table).getByText('Alba la Cra')).toBeTruthy()
    expect(within(table).getByText('3 / 50')).toBeTruthy()
    expect(within(table).getByText('admin_build_stats_unlimited')).toBeTruthy()
    expect(fetcher).toHaveBeenCalledWith(0, '', 'total')
  })

  it('searches after a pause, sorts and loads more pages with the right arguments', async () => {
    const first = Array.from({ length: 50 }, (_, i) => creator(`player${String(i).padStart(2, '0')}`))
    const fetcher = vi.fn(async (page: number) => page === 0 ? stats(first, { rowTotal: 51 }) : stats([creator('zeta')], { rowTotal: 51 }))
    show(fetcher)
    fireEvent.click(await screen.findByRole('button', { name: 'admin_build_stats_more' }))
    await screen.findByRole('link', { name: 'zeta' })
    expect(fetcher).toHaveBeenLastCalledWith(1, '', 'total')
    expect(screen.getAllByRole('row')).toHaveLength(52)
    expect(screen.queryByRole('button', { name: 'admin_build_stats_more' })).toBeNull()

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'private' } })
    await waitFor(() => expect(fetcher).toHaveBeenLastCalledWith(0, '', 'private'))

    vi.useFakeTimers()
    const calls = fetcher.mock.calls.length
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' Alb ' } })
    act(() => { vi.advanceTimersByTime(299) })
    expect(fetcher.mock.calls.length).toBe(calls)
    await act(async () => { vi.advanceTimersByTime(1) })
    expect(fetcher).toHaveBeenLastCalledWith(0, 'Alb', 'private')
  })

  it('does not repeat a creator who slid into the next page', async () => {
    const first = Array.from({ length: 50 }, (_, i) => creator(`player${String(i).padStart(2, '0')}`))
    const fetcher = vi.fn(async (page: number) => page === 0 ? stats(first, { rowTotal: 52 }) : stats([creator('player49'), creator('zeta')], { rowTotal: 52 }))
    show(fetcher)
    fireEvent.click(await screen.findByRole('button', { name: 'admin_build_stats_more' }))
    await screen.findByRole('link', { name: 'zeta' })
    expect(screen.getAllByRole('link', { name: 'player49' })).toHaveLength(1)
    expect(screen.getAllByRole('row')).toHaveLength(52)
  })

  it('ignores an answer that arrives after a newer request', async () => {
    let releaseSlow: (value: Stats) => void = () => {}
    const fetcher = vi.fn((_page: number, _query: string, sort: string) => {
      if (sort === 'private') return new Promise<Stats>(resolve => { releaseSlow = resolve })
      return Promise.resolve(stats([creator(sort === 'recent' ? 'newest' : 'alba')]))
    })
    show(fetcher)
    await screen.findByRole('link', { name: 'alba' })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'private' } })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'recent' } })
    await screen.findByRole('link', { name: 'newest' }, SLOW)
    await act(async () => { releaseSlow(stats([creator('too_late')])) })
    expect(screen.queryByRole('link', { name: 'too_late' })).toBeNull()
    expect(screen.getByRole('link', { name: 'newest' })).toBeTruthy()
  })

  it('reports a failure and retries', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('BUILD_STATS_UNAVAILABLE')).mockResolvedValue(stats([creator('alba')]))
    show(fetcher)
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('admin_build_stats_error')).toBeTruthy()
    fireEvent.click(within(alert).getByRole('button', { name: 'admin_build_stats_retry' }))
    await screen.findByRole('link', { name: 'alba' })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('keeps the figures when a later page fails and retries that page', async () => {
    const first = Array.from({ length: 50 }, (_, i) => creator(`player${String(i).padStart(2, '0')}`))
    const fetcher = vi.fn(async (page: number) => {
      if (page === 1 && fetcher.mock.calls.filter(c => c[0] === 1).length === 1) throw new Error('down')
      return page === 0 ? stats(first, { rowTotal: 51 }) : stats([creator('zeta')], { rowTotal: 51 })
    })
    show(fetcher)
    fireEvent.click(await screen.findByRole('button', { name: 'admin_build_stats_more' }))
    const alert = await screen.findByRole('alert')
    expect(tile('admin_build_stats_total')).toBe('120')
    fireEvent.click(within(alert).getByRole('button', { name: 'admin_build_stats_retry' }))
    await screen.findByRole('link', { name: 'zeta' }, { timeout: 5000 })
    expect(fetcher).toHaveBeenLastCalledWith(1, '', 'total')
  })
})
