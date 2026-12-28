// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import upstream from '@/features/almanax/__tests__/fixtures/dofusdude-almanax-en.json'
import { addDays, normalizeAlmanax, type AlmanaxPayload } from '@/features/almanax/almanax.ts'
import { useToastStore } from '@/store/toastStore.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
const fetchAlmanax = vi.fn<(lang: string) => Promise<AlmanaxPayload>>()
vi.mock('@/features/almanax/api.ts', () => ({ fetchAlmanax: (lang: string) => fetchAlmanax(lang) }))

const { AlmanaxPage } = await import('../AlmanaxPage.tsx')

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const locale = (lang: string) => JSON.parse(read(`public/locales/${lang}/translation.json`)) as Record<string, string>
const NOW = Date.parse('2026-12-28T09:00:00Z')
const payload = (extra: Partial<AlmanaxPayload> = {}): AlmanaxPayload =>
  ({ lang: 'es', from: '2026-12-28', nextChange: Date.parse('2026-12-28T23:00:00Z'), days: normalizeAlmanax(upstream), ...extra })
const renderPage = () => render(<MemoryRouter><AlmanaxPage /></MemoryRouter>)
const writeText = vi.fn(async (_text: string) => {})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  fetchAlmanax.mockReset()
  writeText.mockClear()
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
  useToastStore.setState({ toasts: [] })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('AlmanaxPage', () => {
  it('every key it uses exists, non-empty and without long dashes, in all four languages', () => {
    const keys = new Set<string>()
    for (const file of ['src/pages/AlmanaxPage.tsx', 'src/features/almanax/AlmanaxPanel.tsx', 'src/features/almanax/AlmanaxParts.tsx', 'src/features/almanax/useAlmanax.ts']) {
      for (const m of read(file).matchAll(/'(almanax_[a-z_0-9]+)'/g)) keys.add(m[1])
    }
    for (const n of [1, 2, 3, 4]) keys.add(`almanax_faq_${n}_q`).add(`almanax_faq_${n}_a`)
    expect(keys.size).toBeGreaterThan(40)
    for (const lang of ['es', 'en', 'fr', 'pt']) {
      const json = locale(lang)
      expect([...keys].filter(k => !json[k]?.trim()), lang).toEqual([])
      expect([...keys].filter(k => /[—–]/.test(json[k] ?? '')), lang).toEqual([])
    }
  })

  it('prerenders a loading shell with its title and FAQ, before any data', () => {
    fetchAlmanax.mockReturnValue(new Promise(() => {}))
    const { container } = renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'almanax_title' })).toBeTruthy()
    expect(screen.getByRole('status')).toBeTruthy()
    expect(container.querySelectorAll('.alx-faq dt')).toHaveLength(4)
    expect(container.querySelector('script[type="application/ld+json"]')).toBeTruthy()
  })

  it('keeps the FAQ below the fold while loading and on an error, so it never moves in view', async () => {
    const rule = read('src/features/almanax/almanax.css').match(/\.alx-board\[aria-busy='true'\],\s*\.alx-board:has\(> \.alx-unavailable\)\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/min-height:\s*100vh/)
    fetchAlmanax.mockReturnValue(new Promise(() => {}))
    const loading = renderPage().container
    expect(loading.querySelector('.alx-board')?.getAttribute('aria-busy')).toBe('true')
    cleanup()
    fetchAlmanax.mockRejectedValue(new Error('ALMANAX_UNAVAILABLE'))
    const failed = renderPage().container
    await screen.findByRole('alert')
    expect(failed.querySelector('.alx-board > .alx-unavailable')).toBeTruthy()
  })

  it('shows today prominently, then every day grouped by week', async () => {
    fetchAlmanax.mockResolvedValue(payload())
    const { container } = renderPage()
    const today = await screen.findByRole('article')
    expect(within(today).getByText('Kaokurimono')).toBeTruthy()
    expect(within(today).getByText('Greedy Perceptors')).toBeTruthy()
    expect(within(today).getByText('almanax_kamas')).toBeTruthy()
    expect(within(today).getByText('almanax_changes_at')).toBeTruthy()
    const weeks = container.querySelectorAll('.alx-week')
    expect(weeks).toHaveLength(2)
    expect(weeks[0].querySelector('h3')!.textContent).toBe('almanax_week_this')
    expect(weeks[1].querySelector('h3')!.textContent).toBe('almanax_week_next')
    const rows = container.querySelectorAll('.alx-days li')
    expect(rows).toHaveLength(10)
    expect(rows[0].className).toBe('is-today')
    expect(rows[0].querySelector('time')!.getAttribute('dateTime')).toBe('2026-12-28')
    expect(rows[1].textContent).toContain('almanax_tomorrow_badge')
  })

  it('filters by item text and by bonus type, with an empty state that clears them', async () => {
    fetchAlmanax.mockResolvedValue(payload())
    const { container } = renderPage()
    await screen.findByRole('article')
    const search = screen.getByRole('searchbox')
    fireEvent.change(search, { target: { value: 'rice' } })
    await waitFor(() => expect(container.querySelectorAll('.alx-days li')).toHaveLength(1))
    expect(container.querySelector('.alx-days li')!.textContent).toContain('Rice')

    fireEvent.change(search, { target: { value: '' } })
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'loot' } })
    await waitFor(() => {
      const rows = [...container.querySelectorAll('.alx-days li')]
      expect(rows.length).toBeGreaterThan(0)
      expect(rows.every(r => r.textContent!.includes('Loot'))).toBe(true)
    })

    fireEvent.change(search, { target: { value: 'zzzz' } })
    await screen.findByText('almanax_no_match')
    fireEvent.click(screen.getByRole('button', { name: 'almanax_clear_filters' }))
    await waitFor(() => expect(container.querySelectorAll('.alx-days li')).toHaveLength(10))
  })

  it('copies a 7-day shopping list by default, and longer spans on demand', async () => {
    fetchAlmanax.mockResolvedValue(payload())
    renderPage()
    await screen.findByRole('article')
    const list = screen.getByRole('complementary')
    expect(within(list).getAllByRole('listitem')).toHaveLength(7)
    fireEvent.click(within(list).getByRole('button', { name: 'almanax_copy_list' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    const text = writeText.mock.calls[0][0]
    expect(text.split('\n')).toEqual([
      'almanax_shopping_heading',
      'almanax_quantity Kaokurimono', 'almanax_quantity Rice', 'almanax_quantity Useless Junk', 'almanax_quantity Maggoty Meat',
      'almanax_quantity Clockwork Metronome', 'almanax_quantity Sesame Seed Bread', 'almanax_quantity Armiscreant Hood',
    ])
    expect(useToastStore.getState().toasts[0].message).toBe('almanax_copied_list')
    // Only 10 days of data: longer spans are not offered.
    expect(within(list).getAllByRole('button', { pressed: true })).toHaveLength(1)
    expect(within(list).queryAllByRole('button', { pressed: false })).toHaveLength(0)
  })

  it('offers 7, 14 and 30 days with a full window, the same item added up', async () => {
    const ten = normalizeAlmanax(upstream)
    const days = Array.from({ length: 30 }, (_, i) => ({ ...ten[i % 10], date: addDays('2026-12-28', i) }))
    fetchAlmanax.mockResolvedValue(payload({ days }))
    renderPage()
    await screen.findByRole('article')
    const list = screen.getByRole('complementary')
    const spans = within(list).getAllByRole('button', { name: 'almanax_shopping_days' })
    expect(spans).toHaveLength(3)
    fireEvent.click(spans[2])
    expect(spans[2].getAttribute('aria-pressed')).toBe('true')
    // 30 days over 10 distinct items: each listed once.
    expect(within(list).getAllByRole('listitem')).toHaveLength(10)
  })

  it('tells the player when the copy failed', async () => {
    writeText.mockRejectedValueOnce(new Error('denied'))
    fetchAlmanax.mockResolvedValue(payload())
    renderPage()
    await screen.findByRole('article')
    fireEvent.click(screen.getByRole('button', { name: 'almanax_copy_name_of' }))
    await waitFor(() => expect(useToastStore.getState().toasts[0]?.message).toBe('almanax_copy_failed'))
  })

  it('flags a stale copy and shows an error state with retry', async () => {
    fetchAlmanax.mockResolvedValueOnce(payload({ stale: true }))
    renderPage()
    expect(await screen.findByText('almanax_stale')).toBeTruthy()
    cleanup()
    fetchAlmanax.mockReset()
    fetchAlmanax.mockRejectedValueOnce(new Error('ALMANAX_UNAVAILABLE')).mockResolvedValue(payload())
    renderPage()
    expect((await screen.findByRole('alert')).textContent).toContain('almanax_unavailable')
    fireEvent.click(screen.getByRole('button', { name: 'almanax_retry' }))
    expect(await screen.findByRole('article')).toBeTruthy()
  })
})

describe('registration', () => {
  it('is a route, prerendered in every language and in the sitemap, linked from the footer, nav and home', () => {
    expect(read('src/routes.ts')).toContain("['almanax', 'pages/AlmanaxPage.tsx']")
    expect(read('react-router.config.ts').split('const NOINDEX_PAGES')[0]).toContain("'almanax'")
    expect(read('src/components/SiteFooter.tsx')).toContain("page('almanax'")
    expect(read('src/components/SiteNavSheet.tsx')).toContain("item('almanax'")
    expect(read('src/features/home/HomeGuide.tsx')).toContain("['almanax'")
    expect(read('src/pages/AlmanaxPage.tsx')).toContain("usePageSeo(lang, 'almanax'")
  })
})
