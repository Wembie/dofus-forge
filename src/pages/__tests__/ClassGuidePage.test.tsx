// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import { loadClassGuide } from '@/data/classGuide.server.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))

let loaderData: unknown = null
vi.mock('react-router', async importOriginal => ({
  ...await importOriginal<typeof import('react-router')>(),
  useLoaderData: () => loaderData,
  useParams: () => ({ classId: 'cra' }),
}))

const { ClassGuidePage } = await import('../ClassGuidePage.tsx')

afterEach(cleanup)

const ROOT = join(__dirname, '..', '..', '..')
const locale = (lang: string) => JSON.parse(readFileSync(join(ROOT, 'public', 'locales', lang, 'translation.json'), 'utf8')) as Record<string, string>

// The set brackets and community builds come from the sets catalog and the
// database; the guide's own data is the real Cra file.
const BUILDS = { byElement: { earth: [], fire: [], water: [], air: [] }, classSets: [], builds: [] }
const NOTES = {
  author: 'Tester', patch: '3.8', updated: '2026-12-20',
  sections: { en: [{ title: 'Leveling', body: ['Fire first.'] }] },
}

async function renderGuide(withNotes = false) {
  const guide = await loadClassGuide('en', 'cra')
  loaderData = { ...guide!, notes: withNotes ? { ...NOTES, sections: NOTES.sections.en } : null, ...BUILDS }
  return render(<MemoryRouter><ClassGuidePage /></MemoryRouter>)
}

const jsonLd = (container: HTMLElement) => [...container.querySelectorAll('script[type="application/ld+json"]')]
  .map(s => JSON.parse(s.textContent!) as Record<string, unknown>)

describe('ClassGuidePage', () => {
  it('every text it shows exists, non-empty, in all four languages', async () => {
    const { container } = await renderGuide(true)
    const used = new Set<string>()
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      for (const m of n.textContent!.matchAll(/\b(class_guide_[a-z0-9_]+)/g)) used.add(m[1])
    }
    expect(used.size).toBeGreaterThan(30)
    for (const lang of ['es', 'en', 'fr', 'pt']) {
      const json = locale(lang)
      expect([...used].filter(k => !json[k]?.trim()), lang).toEqual([])
    }
  })

  it('has one h1 and an anchor for every section in the contents', async () => {
    await renderGuide()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const toc = screen.getAllByRole('navigation', { name: 'class_guide_nav_label' })[0]
    const ids = [...toc.querySelectorAll('a')].map(a => a.getAttribute('href')!.slice(1))
    expect(ids).toEqual(['overview', 'element', 'stuff', 'spells', 'community-builds', 'faq'])
    for (const id of ids) expect(document.getElementById(id)).not.toBeNull()
  })

  it('shows the official roles, the level table and every spell pair', async () => {
    const { container } = await renderGuide()
    expect(container.querySelectorAll('.cg-roles li, .cg-roles > *').length).toBeGreaterThanOrEqual(8)
    expect(container.querySelectorAll('.cg-levels tbody tr')).toHaveLength(7)
    expect(container.querySelectorAll('.cg-levels .is-lead').length).toBeGreaterThanOrEqual(7)
    expect(container.querySelectorAll('ol.cg-pairs > li')).toHaveLength(22)
  })

  it('marks itself up as an article with a FAQ', async () => {
    const { container } = await renderGuide()
    const ld = jsonLd(container)
    expect(ld.some(d => d['@type'] === 'TechArticle')).toBe(true)
    const faq = ld.find(d => d['@type'] === 'FAQPage') as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] }
    expect(faq.mainEntity.length).toBeGreaterThanOrEqual(5)
    for (const q of faq.mainEntity) expect(q.acceptedAnswer.text.trim()).not.toBe('')
  })

  it('shows the author notes only when someone wrote them', async () => {
    await renderGuide()
    expect(document.getElementById('notes')).toBeNull()
    cleanup()
    await renderGuide(true)
    const notes = document.getElementById('notes')!
    expect(notes.textContent).toContain('Tester')
    expect(notes.textContent).toContain('Fire first.')
  })
})
