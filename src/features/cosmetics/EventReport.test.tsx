// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import '@/test/i18n.ts'
import { EventReport } from './EventReport.tsx'
import { parseEventReport, type AdminEvent, type EventReport as Report, type EventReportList } from './adminApi.ts'
import type { CosmeticAsset } from './assets.ts'

vi.setConfig({ testTimeout: 60_000 })
const SLOW = { timeout: 10_000 }
afterEach(cleanup)

const event: AdminEvent = {
  slug: 'christmas_2026', revision: 1, title: { es: 'Navidad de la comunidad' }, description: { es: '' },
  starts_at: '2026-12-24T00:00:00Z', ends_at: '2026-12-26T00:00:00Z', status: 'published', popup_mode: 'auto', audience: 'everyone', recipients: [],
  groups: [{ slug: 'avatar', title: { es: 'Elige tu retrato' }, mode: 'one', items: ['kerubim_avatar', 'evangelyne_avatar'] }],
  claimCount: 3, updatedAt: '2026-12-24T00:00:00Z',
}
const items = [
  { id: 'kerubim_avatar', kind: 'avatar', name: { es: 'Kerubim festivo' } },
  { id: 'evangelyne_avatar', kind: 'avatar', name: { es: 'Evangelyne de invierno' } },
] as unknown as CosmeticAsset[]

const report = (list: EventReportList, rows: Report['rows'], extra: Partial<Report> = {}): Report => ({
  eligible: 10, claimed: 3, pending: 7, firstClaim: '2026-12-24T01:00:00Z', lastClaim: '2026-12-25T09:30:00Z',
  choices: [{ group: 'avatar', option: 'kerubim_avatar', count: 2 }, { group: 'avatar', option: 'evangelyne_avatar', count: 1 }],
  days: [{ day: '2026-12-24', count: 2 }, { day: '2026-12-25', count: 1 }],
  list, rowTotal: rows.length, rows, ...extra,
})
const claimedRows = [
  { username: 'alba', at: '2026-12-25T09:30:00Z', choices: { avatar: 'kerubim_avatar' } },
  { username: 'bruno', at: '2026-12-24T01:00:00Z', choices: { avatar: 'evangelyne_avatar' } },
]

function show(fetcher: ReturnType<typeof vi.fn>, onClose = vi.fn()) {
  render(<MemoryRouter><EventReport event={event} items={items} onClose={onClose} fetcher={fetcher as never} /></MemoryRouter>)
  return onClose
}

describe('event report parsing', () => {
  it('keeps valid figures and rows and drops malformed ones', () => {
    const parsed = parseEventReport({
      eligible: 12, claimed: 4, pending: -1, first_claim: 'nope', last_claim: '2026-12-25T00:00:00Z',
      choices: [{ group: 'avatar', option: 'kerubim_avatar', count: 3 }, { group: 1, option: 'x', count: 1 }],
      days: [{ day: '2026-12-24', count: 4 }, { day: 'soon', count: 1 }],
      list: 'claimed', row_total: 1,
      rows: [{ username: 'alba', claimed_at: '2026-12-24T10:00:00Z', choices: { avatar: 'kerubim_avatar', junk: 3 } }, { username: '' }],
    })
    expect(parsed).toMatchObject({ eligible: 12, claimed: 4, pending: 0, firstClaim: null, lastClaim: '2026-12-25T00:00:00Z', list: 'claimed', rowTotal: 1 })
    expect(parsed.choices).toEqual([{ group: 'avatar', option: 'kerubim_avatar', count: 3 }])
    expect(parsed.days).toEqual([{ day: '2026-12-24', count: 4 }])
    expect(parsed.rows).toEqual([{ username: 'alba', at: '2026-12-24T10:00:00Z', choices: { avatar: 'kerubim_avatar' } }])
  })
  it('counts claimers who no longer match the audience as eligible, so the rate stays within 100%', () => {
    expect(parseEventReport({ eligible: 5, claimed: 40, pending: 5 })).toMatchObject({ eligible: 45, claimed: 40, pending: 5 })
    expect(parseEventReport({ eligible: 9, claimed: 4, pending: 5 }).eligible).toBe(9)
  })
  it('reads the join date for the pending list and survives an empty answer', () => {
    expect(parseEventReport({ list: 'pending', rows: [{ username: 'carla', joined: '2026-01-01T00:00:00Z' }] }).rows[0].at).toBe('2026-01-01T00:00:00Z')
    expect(parseEventReport(null)).toMatchObject({ eligible: 0, list: 'claimed', rows: [], choices: [], days: [] })
  })
})

describe('event report', () => {
  it('summarises the event, names what players picked and lists claimers with links', async () => {
    const fetcher = vi.fn().mockResolvedValue(report('claimed', claimedRows))
    show(fetcher)
    const stats = await screen.findByText('cosmetic_report_eligible')
    expect(stats.parentElement?.querySelector('dd')?.textContent).toBe('10')
    expect(screen.getByText('cosmetic_report_rate').parentElement?.querySelector('dd')?.textContent).toMatch(/30/)
    expect(screen.getByRole('heading', { name: 'Elige tu retrato' })).toBeTruthy()
    expect(screen.getAllByText('Kerubim festivo').length).toBeGreaterThan(0)
    const table = screen.getByRole('table')
    expect(within(table).getByRole('link', { name: 'alba' }).getAttribute('href')).toBe('/es/u/alba')
    expect(within(table).getByText('Evangelyne de invierno')).toBeTruthy()
    expect(fetcher).toHaveBeenCalledWith('christmas_2026', 'claimed', 0, '')
  })

  it('switches to the players who never claimed it, from the first page', async () => {
    const fetcher = vi.fn(async (_slug: string, list: EventReportList) => list === 'pending'
      ? report('pending', [{ username: 'carla', at: '2026-01-01T00:00:00Z', choices: {} }])
      : report('claimed', claimedRows))
    show(fetcher)
    fireEvent.click(await screen.findByRole('button', { name: 'cosmetic_report_tab_pending' }))
    expect(await screen.findByRole('link', { name: 'carla' }, SLOW)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'alba' })).toBeNull()
    expect(screen.getByText('cosmetic_report_col_joined')).toBeTruthy()
    expect(screen.queryByText('cosmetic_report_col_choices')).toBeNull()
    expect(fetcher).toHaveBeenLastCalledWith('christmas_2026', 'pending', 0, '')
  })

  it('searches by username after a pause and loads more pages', async () => {
    const page0 = report('claimed', claimedRows, { rowTotal: 3 })
    const page1 = report('claimed', [{ username: 'carmen', at: '2026-12-24T00:30:00Z', choices: {} }], { rowTotal: 3 })
    const fetcher = vi.fn(async (_s: string, _l: EventReportList, page: number, query: string) =>
      query ? report('claimed', [], { rowTotal: 0 }) : page ? page1 : page0)
    show(fetcher)
    fireEvent.click(await screen.findByRole('button', { name: 'explore_load_more' }))
    expect(await screen.findByRole('link', { name: 'carmen' }, SLOW)).toBeTruthy()
    expect(screen.getAllByRole('row')).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'explore_load_more' })).toBeNull()
    fireEvent.change(screen.getByPlaceholderText('cosmetic_report_search'), { target: { value: 'zz' } })
    expect(await screen.findByText('cosmetic_report_no_match', undefined, SLOW)).toBeTruthy()
    expect(fetcher).toHaveBeenLastCalledWith('christmas_2026', 'claimed', 0, 'zz')
  })

  it('offers a retry when the report fails, and goes back to the events', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(report('claimed', []))
    const onClose = show(fetcher)
    fireEvent.click(await screen.findByRole('button', { name: 'cosmetic_admin_refresh' }))
    expect(await screen.findByText('cosmetic_report_empty_claimed', undefined, SLOW)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /cosmetic_report_back/ }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('never lets a slow older answer replace the list you switched to', async () => {
    let releaseSlow: (value: Report) => void = () => {}
    const fetcher = vi.fn((_s: string, list: EventReportList, _p: number, query: string) => {
      if (list === 'claimed' && query === 'al') return new Promise<Report>(resolve => { releaseSlow = resolve })
      return Promise.resolve(list === 'pending' ? report('pending', [{ username: 'alvaro', at: null, choices: {} }]) : report('claimed', claimedRows))
    })
    show(fetcher)
    fireEvent.change(await screen.findByPlaceholderText('cosmetic_report_search'), { target: { value: 'al' } })
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith('christmas_2026', 'claimed', 0, 'al'), SLOW)
    fireEvent.click(screen.getByRole('button', { name: 'cosmetic_report_tab_pending' }))
    expect(await screen.findByRole('link', { name: 'alvaro' }, SLOW)).toBeTruthy()
    releaseSlow(report('claimed', claimedRows))
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(screen.queryByRole('link', { name: 'alba' })).toBeNull()
    expect(screen.getByRole('link', { name: 'alvaro' })).toBeTruthy()
  })
})
