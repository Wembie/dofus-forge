// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import { ALL_RUNES, RUNE_WEIGHT, pointsInLimit } from '@/features/equipment/runeRules.ts'
import { TRANSCENDENCE } from '@/features/equipment/transcendence.ts'
import { runeIconUrl, transcendenceIconUrl } from '@/features/equipment/statDisplay.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))

const { RuneWeightsPage } = await import('../RuneWeightsPage.tsx')

afterEach(cleanup)

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const locale = (lang: string) => JSON.parse(read(`public/locales/${lang}/translation.json`)) as Record<string, string>

function renderPage() {
  return render(<MemoryRouter><RuneWeightsPage /></MemoryRouter>)
}

describe('RuneWeightsPage', () => {
  it('every runesguide key exists, non-empty, in all four languages', () => {
    const src = read('src/pages/RuneWeightsPage.tsx')
    const keys = new Set([...src.matchAll(/'(runesguide_[a-z_]+)'/g)].map(m => m[1]))
    for (const s of ['weights', 'limit', 'exo', 'transcendence', 'faq']) keys.add(`runesguide_${s}_title`)
    for (const n of [1, 2, 3]) keys.add(`runesguide_limit_${n}_title`).add(`runesguide_limit_${n}_body`)
    for (const n of [1, 2, 3, 4, 5]) keys.add(`runesguide_faq_${n}_q`).add(`runesguide_faq_${n}_a`)
    keys.add('nav_runes')
    for (const lang of ['es', 'en', 'fr', 'pt']) {
      const json = locale(lang)
      expect([...keys].filter(k => !json[k]?.trim()), lang).toEqual([])
    }
  })

  it('lists every rune with a weight and an icon, and every transcendence rune', () => {
    for (const stat of ALL_RUNES) {
      expect(RUNE_WEIGHT[stat], stat).toBeGreaterThan(0)
      expect(runeIconUrl(stat), stat).not.toBeNull()
    }
    for (const row of TRANSCENDENCE) expect(transcendenceIconUrl(row.stat), row.stat).not.toBeNull()
    const { container } = renderPage()
    const rows = container.querySelectorAll('tbody tr')
    expect(rows).toHaveLength(ALL_RUNES.length + 4 + TRANSCENDENCE.length)
  })

  it('fits one AP, MP or Range point and three Summons in the 101 limit', () => {
    expect(pointsInLimit('AP')).toBe(1)
    expect(pointsInLimit('MP')).toBe(1)
    expect(pointsInLimit('Range')).toBe(1)
    expect(pointsInLimit('Summons')).toBe(3)
    expect(pointsInLimit('Vitality')).toBe(505)
  })

  it('has one h1, a heading and an anchor per section, and an FAQPage', () => {
    const { container } = renderPage()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(5)
    const toc = screen.getByRole('navigation', { name: 'forgeguide_toc' })
    for (const a of toc.querySelectorAll('a')) {
      expect(document.getElementById(a.getAttribute('href')!.slice(1))).not.toBeNull()
    }
    const ld = [...container.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent!))
    const faq = ld.find(d => d['@type'] === 'FAQPage')
    expect(faq.mainEntity).toHaveLength(5)
  })

  it('is linked from the footer, the nav sheet, the home copy and the prerendered pages', () => {
    expect(read('src/components/SiteFooter.tsx')).toContain("page('runes'")
    expect(read('src/components/SiteNavSheet.tsx')).toContain("item('runes'")
    expect(read('src/features/home/HomeGuide.tsx')).toContain("['runes'")
    expect(read('src/routes.ts')).toContain("['runes', ")
    expect(read('react-router.config.ts').split('const NOINDEX_PAGES')[0]).toContain("'runes'")
  })
})
