// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { createElement } from 'react'
import { Link, MemoryRouter, createRoutesStub, useLocation } from 'react-router'
import { renderToString } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import '@/test/i18n.ts'
import type { SetLink } from '@/data/setGuide.ts'

vi.mock('@/components/SiteHeader.tsx', () => ({ SiteHeader: () => null }))
vi.mock('@/components/SiteFooter.tsx', () => ({ SiteFooter: () => null }))
vi.mock('@/data/setPages.server.ts', () => ({ loadSetPage: vi.fn(), loadSetsIndex: vi.fn() }))

const loaderData = vi.hoisted(() => ({ current: null as unknown }))
// Cards that never finish hydrating: their slices stay waiting, like the
// slices a phone has not reached yet when the player starts typing.
const stalled = vi.hoisted(() => ({ hydrating: false, renders: 0 }))
vi.mock('@/features/set-guide/SetGuideUI.tsx', async importOriginal => {
  const actual = await importOriginal<typeof import('@/features/set-guide/SetGuideUI.tsx')>()
  return {
    ...actual,
    SetCard: (props: Parameters<typeof actual.SetCard>[0]) => {
      if (stalled.hydrating) throw new Promise(() => {})
      stalled.renders++
      return createElement(actual.SetCard, props)
    },
  }
})
vi.mock('react-router', async importOriginal => ({
  ...await importOriginal<typeof import('react-router')>(),
  useLoaderData: () => loaderData.current,
}))

const { SetPage } = await import('../SetPage.tsx')
const { SetsPage } = await import('../SetsPage.tsx')
const { SetCard, StatLine, ElementChips } = await import('@/features/set-guide/SetGuideUI.tsx')

afterEach(cleanup)

const ROOT = join(__dirname, '..', '..', '..')
const locale = (lang: string) => JSON.parse(readFileSync(join(ROOT, 'public', 'locales', lang, 'translation.json'), 'utf8')) as Record<string, string>

const link = (id: number, slug: string, level: number): SetLink => ({ id, slug, name: `Set ${id}`, level, pieces: 3, icon: null, elements: ['earth'], classId: null })

const SET_PAGE = {
  set: { ...link(1, 'gobball-set', 20), classId: 'iop' },
  items: [
    { ankama_id: 10, name: 'Gobball Hat', level: 20, type: 'Hat', slot: 'hat', effects: [{ stat: 'Strength', min: 10, max: 15 }], image_url: null, description: 'Woolly.', conditions: [{ stat: 'Strength', operator: '>', value: 50 }] },
    { ankama_id: 11, name: 'Gobball Cape', level: 18, type: 'Cloak', slot: 'cape', effects: [{ stat: 'Vitality', min: 20, max: 0 }], image_url: null },
  ],
  tiers: [{ pieces: 2, effects: [{ stat: 'AP', min: 1, max: 0 }] }],
  totals: [{ stat: 'AP', value: 1 }, { stat: 'Strength', value: 15 }],
  related: [link(2, 'other-set', 22)],
  buildCount: 0,
}

/** Every translation key a render shows (the test i18n renders keys as text). */
function usedKeys(container: HTMLElement, prefixes: string[]) {
  const used = new Set<string>()
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    for (const word of n.textContent!.split(/\s+/)) if (prefixes.some(p => word.startsWith(p))) used.add(word.replace(/[^a-z_]/g, ''))
  }
  return used
}

function expectInAllLocales(keys: Set<string>) {
  for (const lang of ['es', 'en', 'fr', 'pt']) {
    const json = locale(lang)
    // A count-based key exists as its _one/_other plural forms.
    const missing = [...keys].filter(k => !json[k]?.trim() && !json[`${k}_other`]?.trim())
    expect(missing, lang).toEqual([])
  }
}

describe('SetPage', () => {
  it('loads its builds in the browser, in the room the deploy counted for them', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const row = (id: string) => ({ id, name: `Build ${id}`, class_slug: 'cra', gender: 'male', level: 200, avg_rating: 0, like_count: 0, profiles: { username: 'ana' }, build_tags: [{ tags: { name: 'fire' } }] })
    const fetchMock = vi.fn(async (_url: string) => Response.json([row('b2')]))
    vi.stubGlobal('fetch', fetchMock)
    loaderData.current = { ...SET_PAGE, buildCount: 2 }
    const { container } = render(<MemoryRouter><SetPage /></MemoryRouter>)
    expect(container.querySelectorAll('.sp-builds li[aria-hidden]')).toHaveLength(2)
    await waitFor(() => expect(screen.getByText('Build b2')).toBeTruthy())
    expect(container.querySelectorAll('.sp-builds li')).toHaveLength(1)
    expect(screen.getByText('ana')).toBeTruthy()
    const query = new URL(fetchMock.mock.calls[0][0]).searchParams
    expect(query.get('visibility')).toBe('eq.public')
    expect(query.get('or')).toBe('(snapshot->e.cs.[10],snapshot->e.cs.[11])')

    cleanup()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })))
    const failed = render(<MemoryRouter><SetPage /></MemoryRouter>).container
    await waitFor(() => expect(failed.querySelector('.sp-builds')).toBeNull())
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('asks for no builds, and leaves no gap to fill later, when the deploy found none', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
    const fetchMock = vi.fn(async (_url: string) => Response.json([]))
    vi.stubGlobal('fetch', fetchMock)
    loaderData.current = SET_PAGE
    const { container } = render(<MemoryRouter><SetPage /></MemoryRouter>)
    await act(async () => {})
    expect(fetchMock).not.toHaveBeenCalled()
    expect(container.querySelector('.sp-builds')).toBeNull()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it('renders the set, its tiers, items and related sets with one h1 and its structured data', () => {
    loaderData.current = SET_PAGE
    const { container } = render(<MemoryRouter><SetPage /></MemoryRouter>)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 3, name: 'Gobball Hat' })).toBeTruthy()
    expect(container.querySelector('a[href="/es?set=1"]')).toBeTruthy()
    expect(container.querySelector('a[href="/es/sets/other-set"]')).toBeTruthy()
    expect(container.querySelector('a[href="/es/classes/iop"]')).toBeTruthy()
    const ld = [...container.querySelectorAll('script[type="application/ld+json"]')].map(s => JSON.parse(s.textContent!) as { '@type': string })
    expect(ld.map(d => d['@type']).sort()).toEqual(['BreadcrumbList', 'ItemList'])
  })

  it('every text it shows exists in all four languages', () => {
    loaderData.current = SET_PAGE
    const { container } = render(<MemoryRouter><SetPage /></MemoryRouter>)
    const keys = usedKeys(container, ['set_page_', 'sets_'])
    expect(keys.size).toBeGreaterThan(10)
    expectInAllLocales(keys)
  })

  it('says which pieces the totals wear when the set has more than fit at once', () => {
    loaderData.current = { ...SET_PAGE, totalsOf: ['Gobball Hat'] }
    render(<MemoryRouter><SetPage /></MemoryRouter>)
    expect(screen.getByText('set_page_totals_note_choice')).toBeTruthy()
    expect(screen.queryByText('set_page_totals_note')).toBeNull()
    expectInAllLocales(new Set(['set_page_totals_note_choice']))
  })

  it('shows a not-found state for an unknown set', () => {
    loaderData.current = null
    render(<MemoryRouter><SetPage /></MemoryRouter>)
    expect(screen.getByText('set_page_not_found')).toBeTruthy()
  })
})

describe('SetsPage', () => {
  it('lists every set by level bracket and its texts exist in all four languages', () => {
    loaderData.current = { sets: [link(1, 'a-set', 200), link(2, 'b-set', 120), link(3, 'c-set', 12)] }
    const { container } = render(<MemoryRouter><SetsPage /></MemoryRouter>)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3)
    for (const slug of ['a-set', 'b-set', 'c-set']) expect(container.querySelector(`a[href="/es/sets/${slug}"]`)).toBeTruthy()
    expectInAllLocales(usedKeys(container, ['sets_']))
  })
})

describe('SetsPage filters', () => {
  function Url() {
    return <output data-testid="url">{useLocation().search}</output>
  }
  function renderSets(entry: string) {
    loaderData.current = { sets: [link(1, 'a-set', 200), { ...link(2, 'b-set', 200), elements: ['fire'] }] }
    return render(<MemoryRouter initialEntries={[entry]}><Url /><Link to="/sets">header link</Link><SetsPage /></MemoryRouter>)
  }
  const box = () => screen.getByRole('searchbox') as HTMLInputElement
  const search = () => screen.getByTestId('url').textContent
  const wait = (ms: number) => act(() => new Promise(resolve => setTimeout(resolve, ms)))

  it('Reset clears the filters for good when a text was typed too', async () => {
    renderSets('/sets?q=set&element=fire&level=200-200')
    expect(box().value).toBe('set')
    fireEvent.click(screen.getByRole('button', { name: 'lib_reset' }))
    await wait(450)
    expect(search()).toBe('')
    expect(box().value).toBe('')
  })

  it('keeps a filter chosen right after typing, and the text', async () => {
    const { container } = renderSets('/sets')
    fireEvent.change(box(), { target: { value: 'set ' } })
    fireEvent.click(container.querySelector('button[data-element="fire"]')!)
    await wait(450)
    expect(search()).toBe('?element=fire&q=set')
    expect(box().value).toBe('set ')
  })

  it('keeps that filter when the page is still applying it as the text is sent', async () => {
    loaderData.current = { sets: [{ ...link(2, 'b-set', 200), elements: ['fire'] }] }
    let delay = 0
    const Stub = createRoutesStub([{
      path: '/sets', Component: () => <><Url /><SetsPage /></>, HydrateFallback: () => null,
      loader: () => new Promise(resolve => setTimeout(() => resolve(null), delay)),
    }])
    const { container } = render(<Stub initialEntries={['/sets']} />)
    await screen.findByRole('searchbox')
    delay = 600
    fireEvent.change(box(), { target: { value: 'set' } })
    fireEvent.click(container.querySelector('button[data-element="fire"]')!)
    await waitFor(() => expect(search()).toContain('q=set'), { timeout: 4000 })
    expect(search()).toContain('element=fire')
  })

  it('follows the URL when a link to Sets drops the search', async () => {
    const { container } = renderSets('/sets?q=zzz')
    expect(container.querySelectorAll('.sp-card')).toHaveLength(0)
    fireEvent.click(screen.getByRole('link', { name: 'header link' }))
    await wait(450)
    expect(search()).toBe('')
    expect(box().value).toBe('')
    expect(container.querySelectorAll('.sp-card')).toHaveLength(2)
  })
})

describe('SetsPage on a phone', () => {
  const many = Array.from({ length: 60 }, (_, i) => ({ ...link(i + 1, `set-${i + 1}`, 200), top: [{ stat: 'AP', value: 1 }] }))

  it('prerenders every set link (crawlers) in Suspense slices hydrated one by one', () => {
    loaderData.current = { sets: many }
    const html = renderToString(<MemoryRouter><SetsPage /></MemoryRouter>)
    for (const s of many) expect(html).toContain(`href="/es/sets/${s.slug}"`)
    expect(html.match(/<!--\$-->/g)).toHaveLength(Math.ceil(many.length / 24))
  })

  it('still narrows the list with the search box', () => {
    loaderData.current = { sets: many }
    const { container } = render(<MemoryRouter><SetsPage /></MemoryRouter>)
    expect(container.querySelectorAll('.sp-card')).toHaveLength(60)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Set 5' } })
    expect([...container.querySelectorAll('.sp-card h3')].map(h => h.textContent)).toEqual(['Set 5', ...Array.from({ length: 10 }, (_, i) => `Set ${50 + i}`)])
  })

  it('a search typed while slices are still hydrating renders only its results, never the waiting slices', async () => {
    loaderData.current = { sets: many }
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(<MemoryRouter><SetsPage /></MemoryRouter>)
    stalled.hydrating = true
    const root = await act(async () => hydrateRoot(container, <MemoryRouter><SetsPage /></MemoryRouter>))
    stalled.hydrating = false
    stalled.renders = 0
    await act(async () => { fireEvent.change(container.querySelector('input[type="search"]')!, { target: { value: 'Set 5' } }) })
    expect([...container.querySelectorAll('.sp-card h3')].map(h => h.textContent)).toEqual(['Set 5', ...Array.from({ length: 10 }, (_, i) => `Set ${50 + i}`)])
    // Hydrating the waiting slices first would render all 60 cards.
    expect(stalled.renders).toBe(11)
    act(() => root.unmount())
    container.remove()
  })

  it('a card renders the same chips and stat lines as the standalone components', () => {
    const set = { ...link(7, 'x-set', 120), elements: ['fire', 'air'] as SetLink['elements'], top: [{ stat: 'AP', value: 2 }, { stat: 'Vitality', value: -50 }] }
    const card = render(<MemoryRouter><SetCard set={set} /></MemoryRouter>).container
    const parts = render(<>
      <ElementChips elements={set.elements} iconOnly />
      <StatLine stat="AP" min={2} /><StatLine stat="Vitality" min={-50} />
    </>).container
    expect(card.querySelector('.sp-elements')!.outerHTML).toBe(parts.querySelector('.sp-elements')!.outerHTML)
    expect([...card.querySelectorAll('.sp-stat')].map(e => e.outerHTML)).toEqual([...parts.querySelectorAll('.sp-stat')].map(e => e.outerHTML))
  })
})

describe('set pages wiring', () => {
  const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

  it('are routed, prerendered and linked from the site navigation', () => {
    expect(read('src/routes.ts')).toContain("['sets/:slug', ")
    expect(read('react-router.config.ts')).toContain('SET_SLUGS.map(slug => `sets/${slug}`)')
    expect(read('src/components/SiteFooter.tsx')).toContain("page('sets', 'nav_sets')")
    expect(read('src/components/SiteHeader.tsx')).toContain("['sets', 'nav_sets', Library")
    expect(read('src/pages/BuilderPage.tsx')).toContain("navToLangPath('sets')")
  })
})
