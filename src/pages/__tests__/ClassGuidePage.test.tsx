// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { act, render, screen, cleanup, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import { loadClassGuide } from '@/data/classGuide.server.ts'
import type { DofusClass } from '@/engine/types.ts'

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

async function renderGuide(withNotes = false, patch?: unknown, builds: unknown[] = [], classId: DofusClass = 'cra') {
  const guide = await loadClassGuide('en', classId)
  loaderData = { ...guide!, notes: withNotes ? { ...NOTES, sections: NOTES.sections.en } : null, ...BUILDS, builds, ...(patch !== undefined ? { patch } : {}) }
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
    expect(ids).toEqual(['overview', 'element', 'gear', 'stuff', 'spells', 'patch', 'community-builds', 'faq'])
    for (const id of ids) expect(document.getElementById(id)).not.toBeNull()
  })

  it('shows the official roles, the level table and every spell pair', async () => {
    const { container } = await renderGuide()
    expect(container.querySelectorAll('.cg-roles li, .cg-roles > *').length).toBeGreaterThanOrEqual(8)
    expect(container.querySelectorAll('.cg-levels tbody tr')).toHaveLength(7)
    expect(container.querySelectorAll('.cg-levels .is-lead').length).toBeGreaterThanOrEqual(7)
    expect(container.querySelectorAll('ol.cg-pairs > li')).toHaveLength(22)
  })

  it('shows the role values as the game has them, against the highest of all classes', async () => {
    const roles = (container: HTMLElement) => [...container.querySelectorAll('.cg-roles li')].map(li => [li.querySelector('b')!.textContent, li.querySelector('i')!.style.width])
    const iop = (await renderGuide(false, undefined, [], 'iop')).container
    expect(roles(iop)[0]).toEqual(['12', '100%'])
    expect(iop.textContent).not.toMatch(/\d\/10/)
    expect(JSON.stringify(jsonLd(iop))).not.toMatch(/\d\/10/)
    cleanup()
    const [value, width] = roles((await renderGuide()).container)[0]
    expect(value).toBe('10')
    expect(parseFloat(width!)).toBeCloseTo(83.3, 1)
  })

  it('shows the Forger gear one element at a time, each build linking to the planner', async () => {
    const { container } = await renderGuide()
    const panels = [...container.querySelectorAll<HTMLOListElement>('ol.cg-gear')]
    expect(panels).toHaveLength(4)
    expect(panels.filter(p => !p.hidden)).toHaveLength(1)
    for (const p of panels) expect(p.querySelectorAll(':scope > li')).toHaveLength(8)
    const links = [...container.querySelectorAll<HTMLAnchorElement>('.cg-gear-open')]
    expect(links).toHaveLength(32)
    for (const a of links) expect(a.getAttribute('href')).toMatch(/\?b=v1:/)
    const radios = screen.getAllByRole('radio')
    expect(radios.filter(r => r.getAttribute('aria-checked') === 'true')).toHaveLength(1)
    radios[1].click()
    await screen.findAllByRole('radio')
    expect(panels.findIndex(p => !p.hidden)).toBe(1)
  })

  it('says what changed since the previous patch, or that nothing did', async () => {
    await renderGuide()
    const section = document.getElementById('patch')!
    expect(section.textContent).toContain('class_guide_patch_none')
    expect(section.querySelector('table')).toBeNull()
    cleanup()
    await renderGuide(false, {
      patch: '3.8', from: '3.7.14.18', to: '3.8.4.9', isNew: false, added: ['New Arrow'], removed: 0,
      changed: [{ id: 1, name: 'Magic Arrow', image: null, fields: [
        { field: 'range', before: [1, 6], after: [1, 8] },
        { field: 'hits', before: [{ kind: 'damage', element: 'air', min: 25, max: 28 }], after: [{ kind: 'damage', element: 'air', min: 27, max: 30 }] },
      ] }],
    })
    const rows = [...document.querySelectorAll('#patch tbody tr')].map(r => [...r.querySelectorAll('th, td')].map(c => c.textContent))
    expect(rows).toEqual([
      ['Magic Arrow', 'class_guide_patch_field_range', '1–6', '1–8'],
      ['class_guide_patch_field_hits', 'elem_air 25–28', 'elem_air 27–30'],
    ])
    expect(document.getElementById('patch')!.textContent).toContain('class_guide_patch_added')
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

  it('drops the builds that are no longer public, and keeps the list when it cannot check', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const build = (id: string) => ({ id, name: `Build ${id}`, classSlug: 'cra', gender: 'male', level: 200, rating: 0, likes: 0, author: 'ana', elements: [] })
    const fetchMock = vi.fn(async (_url: string) => new Response('[{"id":"b2"}]'))
    vi.stubGlobal('fetch', fetchMock)
    await renderGuide(false, undefined, [build('b1'), build('b2')])
    expect(screen.getByText('Build b1')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('Build b1')).toBeNull())
    expect(screen.getByText('Build b2')).toBeTruthy()
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['https://x.supabase.co/rest/v1/builds?id=in.(b1,b2)&visibility=eq.public&select=id'])

    cleanup()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })))
    await renderGuide(false, undefined, [build('b1'), build('b2')])
    await act(async () => {})
    expect(screen.getByText('Build b1')).toBeTruthy()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })
})
