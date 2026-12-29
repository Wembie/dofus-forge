// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import { EXCLUSIVE_REWARDS } from '@/features/profile/exclusiveRewards.ts'
import { COSMETIC_FRAMES } from '@/features/cosmetics/frames.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))

const { StreaksGuidePage } = await import('../StreaksGuidePage.tsx')

afterEach(cleanup)

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const locale = (lang: string) => JSON.parse(read(`public/locales/${lang}/translation.json`)) as Record<string, string>
const renderPage = () => render(<MemoryRouter><StreaksGuidePage /></MemoryRouter>)
const table = (sectionId: string) => document.getElementById(sectionId)!.querySelector('table')!
const cells = (row: Element) => [...row.querySelectorAll('th, td')].map(c => c.textContent)

describe('StreaksGuidePage', () => {
  it('every key it uses exists, non-empty, in all four languages', () => {
    const src = read('src/pages/StreaksGuidePage.tsx')
    const keys = new Set([...src.matchAll(/'(streaks_guide_[a-z_0-9]+)'/g)].map(m => m[1]))
    for (const s of ['earn', 'lose', 'slots', 'frames', 'rewards', 'keep', 'faq']) keys.add(`streaks_guide_${s}_title`)
    for (const n of [1, 2, 3, 4]) keys.add(`streaks_guide_earn_${n}_title`).add(`streaks_guide_earn_${n}_body`)
    for (const n of [1, 2, 3, 4, 5, 6, 7]) keys.add(`streaks_guide_faq_${n}_q`).add(`streaks_guide_faq_${n}_a`)
    for (const r of ['record', 'frames', 'rewards', 'builds', 'slots']) keys.add(`streaks_guide_keep_row_${r}`)
    for (const a of ['kept', 'builds_after', 'slots_after']) keys.add(`streaks_guide_keep_${a}`)
    keys.delete('streaks_guide_rewards_intro')
    keys.add('streaks_guide_rewards_intro_one').add('streaks_guide_rewards_intro_other')
    for (const k of ['streaks_guide_nav', 'streaks_guide_link', 'streaks_guide_link_short', 'streaks_guide_link_full', 'streaks_guide_slots_link']) keys.add(k)
    for (const lang of ['es', 'en', 'fr', 'pt']) {
      const json = locale(lang)
      expect([...keys].filter(k => !json[k]?.trim()), lang).toEqual([])
      expect([...keys].filter(k => /[—–]/.test(json[k] ?? '')), lang).toEqual([])
    }
  })

  it('shows the slot table from the shared server rule: 50 base, +1 every 5 active days, no cap', () => {
    renderPage()
    const rows = [...table('slots').querySelectorAll('tbody tr')].map(cells)
    expect(rows.map(r => r.slice(1))).toEqual([
      ['+0', '50'], ['+1', '51'], ['+1', '51'], ['+2', '52'], ['+2', '52'], ['+6', '56'], ['+12', '62'], ['+20', '70'], ['+73', '123'],
    ])
  })

  it('lists the four rank frames and every exclusive reward in day order', () => {
    renderPage()
    expect(table('frames').querySelectorAll('tbody tr')).toHaveLength(COSMETIC_FRAMES.length)
    const rewardRows = [...table('rewards').querySelectorAll('tbody tr')]
    expect(rewardRows).toHaveLength(EXCLUSIVE_REWARDS.length)
    const names = rewardRows.map(r => r.querySelector('th')!.textContent)
    expect(names[0]).toBe('exclusive_kerubim_name')
    expect(names[names.length - 1]).toBe('exclusive_ogrest_name')
    expect(rewardRows[0].querySelector('img')!.getAttribute('src')).toBe(EXCLUSIVE_REWARDS.find(r => r.slug === 'kerubim')!.avatarPath)
  })

  it('says only the extra slots depend on the current streak', () => {
    renderPage()
    const rows = [...table('keep').querySelectorAll('tbody tr')].map(cells)
    expect(rows).toContainEqual(['streaks_guide_keep_row_slots', 'streaks_guide_keep_slots_after'])
    expect(rows.filter(r => r[1] === 'streaks_guide_keep_kept')).toHaveLength(3)
  })

  it('shows the local day change only after mount, next to the UTC rule', () => {
    renderPage()
    const card = within(document.getElementById('earn')!).getByText('streaks_guide_earn_2_body').closest('li')!
    expect(within(card).getByText('streaks_guide_earn_local')).toBeTruthy()
  })

  it('reserves the local day line in the prerender, hidden until the visitor clock is known', () => {
    const host = document.createElement('div')
    host.innerHTML = renderToString(<MemoryRouter><StreaksGuidePage /></MemoryRouter>)
    const line = host.querySelector('#earn .rd-streaks-local')!
    expect(line.textContent).toBe('streaks_guide_earn_local')
    expect(line.getAttribute('style')).toContain('visibility:hidden')
    expect(line.getAttribute('aria-hidden')).toBe('true')
    renderPage()
    const shown = document.getElementById('earn')!.querySelector('.rd-streaks-local')!
    expect(shown.getAttribute('style') ?? '').not.toContain('hidden')
    expect(shown.getAttribute('aria-hidden')).toBeNull()
  })

  it('has one h1, a heading and an anchor per section, and an FAQPage', () => {
    const { container } = renderPage()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(7)
    const toc = screen.getByRole('navigation', { name: 'forgeguide_toc' })
    for (const a of toc.querySelectorAll('a')) expect(document.getElementById(a.getAttribute('href')!.slice(1))).not.toBeNull()
    const ld = [...container.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent!))
    expect(ld.find(d => d['@type'] === 'FAQPage').mainEntity).toHaveLength(7)
    expect(ld.find(d => d['@type'] === 'TechArticle').url).toBe('https://dofusforge.com/es/streaks')
  })

  it('is routed, prerendered and linked from the footer, nav sheet, streak panel and profile', () => {
    expect(read('src/routes.ts')).toContain("['streaks', 'pages/StreaksGuidePage.tsx']")
    expect(read('react-router.config.ts').split('const NOINDEX_PAGES')[0]).toContain("'streaks'")
    expect(read('src/components/SiteFooter.tsx')).toContain("page('streaks'")
    expect(read('src/components/SiteNavSheet.tsx')).toContain("item('streaks'")
    expect(read('src/features/profile/StreakPanel.tsx')).toContain('streaks_guide_link')
    expect(read('src/pages/UserProfilePage.tsx')).toContain('streaks`}')
    expect(read('src/features/profile/OwnerBuildBreakdown.tsx')).toContain('streaks#slots')
  })
})
