import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const render = vi.fn(() => ({ asPng: () => new Uint8Array([137, 80, 78, 71]) }))
vi.mock('@cf-wasm/resvg/workerd', () => ({ Resvg: { async: vi.fn(async () => ({ render })) } }))
vi.mock('../fonts/Cinzel-Bold.ttf', () => ({ default: new ArrayBuffer(0) }))
vi.mock('../fonts/Inter-Regular.ttf', () => ({ default: new ArrayBuffer(0) }))
vi.mock('../fonts/JetBrainsMono-Bold.ttf', () => ({ default: new ArrayBuffer(0) }))
vi.mock('../ogImage.ts', () => ({ renderBuildSvg: vi.fn(async () => '<svg/>') }))
vi.mock('../buildImageData.ts', () => ({ buildOgImageData: vi.fn(async () => ({})) }))
vi.mock('../ogPages.ts', () => ({
  CARD_STATS: {},
  ELEMENT_COLOR: {},
  renderSetSvg: vi.fn(async () => '<svg/>'),
  renderClassSvg: vi.fn(async () => '<svg/>'),
  setIdForSlug: vi.fn((slug: string) => (slug === 'abyss-set' ? 1 : undefined)),
  setFacts: vi.fn(() => ({ items: [], level: 200, elements: [], totals: [] })),
}))
vi.mock('../data.ts', () => ({
  getEquipment: vi.fn(async () => []),
  getSets: vi.fn(async () => [{ ankama_id: 1, name: 'Abyss Set', items: [], bonuses: {} }]),
  getClassNames: vi.fn(async () => ({ cra: { en: 'Cra', es: 'Cra', fr: 'Crâ', pt: 'Cra' } })),
  getTranslation: vi.fn(async () => ({})),
  toDataUri: vi.fn(async () => undefined),
  statIconDataUri: vi.fn(async () => undefined),
}))

vi.mock('../webpCodec.ts', () => ({ decodeWebp: vi.fn() }))
const renderProfileSvg = vi.fn(async () => '<svg/>')
vi.mock('../ogProfile.ts', async importOriginal => ({ ...(await importOriginal<typeof import('../ogProfile.ts')>()), renderProfileSvg }))

const { default: worker } = await import('../index.ts')
const { buildCardKey, pageCardKey } = await import('../ogRender.ts')
const { buildOgImageData } = await import('../buildImageData.ts')
const { getTranslation } = await import('../data.ts')

const ID = '26ba3a5b-43a7-4e5d-ae86-4abb11865e4e'
const SUPABASE_URL = 'https://x.supabase.co'
let buildRow: Record<string, unknown> | null
let upstream: Response
const store = new Map<string, Response>()

function env(extra: Record<string, unknown> = {}) {
  return {
    ASSETS: { fetch: async () => new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }) },
    SUPABASE_URL,
    SUPABASE_ANON_KEY: 'anon',
    ASSETS_BUCKET: { get: async () => null },
    ...extra,
  } as never
}

beforeEach(() => {
  store.clear()
  render.mockClear()
  buildRow = { name: 'B', class_slug: 'iop', level: 200, gender: 'male', visibility: 'public', snapshot: {}, profiles: null, updated_at: '2026-10-01T00:00:00Z' }
  upstream = new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png' } })
  vi.stubGlobal('caches', {
    default: {
      match: async (req: Request) => store.get(req.url)?.clone(),
      put: async (req: Request, res: Response) => {
        if (req.method !== 'GET') throw new TypeError('Cache API only accepts GET')
        store.set(req.url, res)
      },
    },
  })
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (new URL(url).origin === new URL(SUPABASE_URL).origin) return new Response(JSON.stringify(buildRow ? [buildRow] : []), { status: 200 })
    return upstream
  }))
})
afterEach(() => vi.unstubAllGlobals())

const og = (query = '', init?: RequestInit) => worker.fetch(new Request(`https://dofusforge.com/og/en/${ID}.png${query}`, init), env())

describe('OG image route', () => {
  it('renders once per build version, whatever query string the request carries', async () => {
    expect((await og('?x=1')).status).toBe(200)
    expect((await og('?x=2')).status).toBe(200)
    expect((await og('')).status).toBe(200)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('re-renders after the build is edited (new updated_at)', async () => {
    await og()
    buildRow!.updated_at = '2026-10-02T00:00:00Z'
    await og()
    expect(render).toHaveBeenCalledTimes(2)
  })

  it('stops serving a cached image once the build is private, hidden or deleted', async () => {
    expect((await og()).status).toBe(200)
    buildRow = null
    expect((await og()).status).toBe(404)
  })

  it('rejects methods other than GET/HEAD without rendering', async () => {
    const res = await og('', { method: 'POST' })
    expect(res.status).toBe(405)
    expect(render).not.toHaveBeenCalled()
  })

  it('answers 429 from the optional rate limiter before rendering', async () => {
    const limiter = { limit: vi.fn(async () => ({ success: false })) }
    const res = await worker.fetch(new Request(`https://dofusforge.com/og/en/${ID}.png`), env({ OG_RATE_LIMITER: limiter }))
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('60')
    expect(render).not.toHaveBeenCalled()
  })

  it('reads the row again, uncached, when asked for a version newer than the cached row', async () => {
    const fresh = { ...buildRow!, updated_at: '2026-10-02T00:00:00Z' }
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify([init?.cache === 'no-store' ? fresh : buildRow])))
    vi.stubGlobal('fetch', fetchMock)
    const put = vi.fn(async () => undefined)
    const res = await worker.fetch(new Request(`https://dofusforge.com/og/en/${ID}.png?v=${Date.parse(fresh.updated_at)}-x`), env({ OG_BUCKET: { get: async () => null, put } }))
    expect(res.status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(put).toHaveBeenCalledWith(buildCardKey(ID, 'en', fresh.updated_at), expect.any(Uint8Array), expect.anything())
  })

  it('keeps the cached row for the version it already knows, or an older one', async () => {
    const fetchMock = vi.mocked(fetch)
    await og(`?v=${Date.parse('2026-10-01T00:00:00Z')}-x`)
    await og(`?v=${Date.parse('2026-09-01T00:00:00Z')}-x`)
    await og('?v=nonsense')
    expect(fetchMock.mock.calls.every(([, init]) => (init as RequestInit | undefined)?.cache !== 'no-store')).toBe(true)
  })

  it('answers 404 when the uncached row says the build is no longer visible', async () => {
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => new Response(JSON.stringify(init?.cache === 'no-store' ? [] : [buildRow]))))
    expect((await og(`?v=${Date.parse('2026-10-02T00:00:00Z')}-x`)).status).toBe(404)
    expect(render).not.toHaveBeenCalled()
  })

  it('sends security headers on cache hits too', async () => {
    await og()
    const hit = await og()
    expect(hit.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(hit.headers.get('Strict-Transport-Security')).toContain('max-age=')
  })
})

describe('set and class OG cards', () => {
  const card = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://dofusforge.com/og/${path}`, init), env())

  it('renders a set card and a class card as PNG', async () => {
    for (const path of ['en/set/abyss-set.png', 'fr/class/cra.png']) {
      const res = await card(path)
      expect(res.status).toBe(200)
      expect(res.headers.get('Content-Type')).toBe('image/png')
    }
  })

  it('answers 404 for a set or class that does not exist', async () => {
    expect((await card('en/set/no-such-set.png')).status).toBe(404)
    expect((await card('en/class/no-such-class.png')).status).toBe(404)
  })

  it('renders once per game-data version, whatever query string the request carries', async () => {
    await card('es/set/abyss-set.png?v=1')
    await card('es/set/abyss-set.png?v=2')
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('rejects methods other than GET/HEAD without rendering', async () => {
    expect((await card('en/set/abyss-set.png', { method: 'POST' })).status).toBe(405)
    expect(render).not.toHaveBeenCalled()
  })
})

describe('stored share cards (OG bucket)', () => {
  const bucket = () => {
    const objects = new Map<string, Uint8Array>()
    return {
      objects,
      get: vi.fn(async (key: string) => (objects.has(key) ? { arrayBuffer: async () => objects.get(key)!.slice().buffer } : null)),
      put: vi.fn(async (key: string, value: Uint8Array) => { objects.set(key, value) }),
    }
  }
  const buildCard = (b: ReturnType<typeof bucket>) => worker.fetch(new Request(`https://dofusforge.com/og/en/${ID}.png`), env({ OG_BUCKET: b }))

  it('serves a stored card without rendering it', async () => {
    const b = bucket()
    b.objects.set(buildCardKey(ID, 'en', '2026-10-01T00:00:00Z'), new Uint8Array([137, 80, 78, 71, 9]))
    const res = await buildCard(b)
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([137, 80, 78, 71, 9]))
    expect(render).not.toHaveBeenCalled()
  })

  it('stores what it renders, so another location serves it without rendering again', async () => {
    const b = bucket()
    await buildCard(b)
    expect(b.put).toHaveBeenCalledWith(buildCardKey(ID, 'en', '2026-10-01T00:00:00Z'), expect.any(Uint8Array), expect.anything())
    store.clear() // another Cloudflare location: its own empty cache
    expect((await buildCard(b)).status).toBe(200)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('a new build version gets a new card', async () => {
    const b = bucket()
    await buildCard(b)
    buildRow!.updated_at = '2026-10-02T00:00:00Z'
    store.clear()
    await buildCard(b)
    expect(render).toHaveBeenCalledTimes(2)
  })

  it('still renders when the bucket fails', async () => {
    const failing = { get: vi.fn(async () => { throw new Error('R2 down') }), put: vi.fn(async () => { throw new Error('R2 down') }) }
    const res = await worker.fetch(new Request(`https://dofusforge.com/og/en/${ID}.png`), env({ OG_BUCKET: failing }))
    expect(res.status).toBe(200)
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('never serves the stored card of a build that is no longer public', async () => {
    const b = bucket()
    b.objects.set(buildCardKey(ID, 'en', '2026-10-01T00:00:00Z'), new Uint8Array([137, 80, 78, 71]))
    buildRow = null
    expect((await buildCard(b)).status).toBe(404)
    expect(b.get).not.toHaveBeenCalled()
  })

  it('stores set and class cards under one key per page', async () => {
    const b = bucket()
    await worker.fetch(new Request('https://dofusforge.com/og/es/set/abyss-set.png'), env({ OG_BUCKET: b }))
    expect(b.put).toHaveBeenCalledWith(pageCardKey('es', 'set', 'abyss-set'), expect.any(Uint8Array), expect.anything())
    store.clear()
    await worker.fetch(new Request('https://dofusforge.com/og/es/set/abyss-set.png'), env({ OG_BUCKET: b }))
    expect(render).toHaveBeenCalledTimes(1)
  })

  it('does not store anything for a set that does not exist', async () => {
    const b = bucket()
    expect((await worker.fetch(new Request('https://dofusforge.com/og/en/set/no-such-set.png'), env({ OG_BUCKET: b }))).status).toBe(404)
    expect(b.put).not.toHaveBeenCalled()
  })
})

describe('item image fallback', () => {
  const item = () => worker.fetch(new Request('https://dofusforge.com/img/item/999999-64.png'), env())

  it('serves upstream PNGs with a pinned image type', async () => {
    const res = await item()
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
  })

  it.each(['text/html', 'image/svg+xml', 'application/octet-stream'])('never serves upstream %s on our origin', async type => {
    upstream = new Response('<script>alert(1)</script>', { headers: { 'Content-Type': type } })
    const res = await item()
    expect(res.status).toBe(404)
    expect(res.headers.get('Content-Type')).not.toBe(type)
  })
})

describe('item image size fallback', () => {
  it('serves the 64 px icon when the 128 px one does not exist yet', async () => {
    const asked: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      asked.push(url)
      return url.endsWith('-128.png') ? new Response('missing', { status: 404 }) : new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png' } })
    }))
    const res = await worker.fetch(new Request('https://dofusforge.com/img/item/19089-128.png'), env())
    expect(res.status).toBe(200)
    expect(res.headers.get('Content-Type')).toBe('image/png')
    expect(asked.map(u => u.split('/').pop())).toEqual(['19089-128.png', '19089-64.png'])
  })

  it('still answers 404 when neither size exists', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('missing', { status: 404 })))
    const res = await worker.fetch(new Request('https://dofusforge.com/img/item/1-128.png'), env())
    expect(res.status).toBe(404)
  })

  it('does not try another size for a 64 px request', async () => {
    const fetchMock = vi.fn(async () => new Response('missing', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)
    await worker.fetch(new Request('https://dofusforge.com/img/item/1-64.png'), env())
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('prerendered build and profile pages', () => {
  const PRERENDERED = '<html>prerendered build</html>'
  const FALLBACK = '<html><head><title>Dofus Forge</title><meta property="og:title" content="Dofus Forge" /><meta property="og:locale" content="en_US" /></head><body>app</body></html>'
  let profileRows: unknown[]

  // dist/client as the ASSETS binding sees it: one prerendered build page
  // (+ its .data), one prerendered profile, and the SPA fallback.
  function siteEnv() {
    return env({
      ASSETS: {
        fetch: async (req: Request) => {
          const path = new URL(req.url).pathname
          if (path === '/__spa-fallback') return new Response(FALLBACK, { headers: { 'Content-Type': 'text/html' } })
          if (path === `/es/build/${ID}` || path === '/u/someone') return new Response(PRERENDERED, { headers: { 'Content-Type': 'text/html' } })
          if (path === `/es/build/${ID}.data` || path === '/u/someone.data') return new Response('data')
          return new Response('Not found', { status: 404 })
        },
      },
    })
  }
  const get = (path: string) => worker.fetch(new Request(`https://dofusforge.com${path}`), siteEnv())

  beforeEach(() => {
    profileRows = [{ username: 'someone' }]
    vi.stubGlobal('HTMLRewriter', class {
      private handlers: [string, { element(el: { setInnerContent(v: string): void; setAttribute(k: string, v: string): void }): void }][] = []
      on(selector: string, handler: (typeof this.handlers)[number][1]) { this.handlers.push([selector, handler]); return this }
      async transform(res: Response) {
        let html = await res.text()
        for (const [selector, h] of this.handlers) {
          if (selector === 'meta[property="og:title"]') h.element({ setInnerContent() {}, setAttribute: (_k, v) => { html = html.replace('content="Dofus Forge"', `content="${v}"`) } })
          if (selector === 'meta[property="og:locale"]') {
            let tag = ''
            h.element({ setInnerContent() {}, setAttribute: (_k, v) => { tag = `<meta property="og:locale" content="${v}" />` }, after: (extra: string) => { tag += extra } } as never)
            html = html.replace('<meta property="og:locale" content="en_US" />', tag)
          }
        }
        return new Response(html, res)
      }
    })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(url)
      if (u.pathname.endsWith('/profiles')) return new Response(JSON.stringify(profileRows))
      if (u.origin === new URL(SUPABASE_URL).origin) return new Response(JSON.stringify(buildRow ? [buildRow] : []))
      return upstream
    }))
  })

  it.each(['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'])('answers %s to a build or profile page with 405', async method => {
    for (const path of [`/es/build/${ID}`, '/u/someone']) {
      const res = await worker.fetch(new Request(`https://dofusforge.com${path}`, { method }), siteEnv())
      expect(res.status, path).toBe(405)
      expect(res.headers.get('Allow')).toBe('GET, HEAD')
    }
  })

  it('serves the prerendered page while the build is public', async () => {
    const res = await get(`/es/build/${ID}`)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe(PRERENDERED)
  })

  it('answers 404 with the app document once the build is private or deleted', async () => {
    buildRow = null
    const res = await get(`/es/build/${ID}`)
    expect(res.status).toBe(404)
    const html = await res.text()
    expect(html).not.toContain('prerendered')
    expect(html).toContain('<body>app</body>')
  })

  it('serves an unlisted build through the app document, with its preview tags', async () => {
    buildRow!.visibility = 'unlisted'
    const html = await (await get(`/es/build/${ID}`)).text()
    expect(html).not.toContain('prerendered')
    expect(html).toContain('content="B | ')
  })

  it('gives the app document of a build the og:locale of its language', async () => {
    buildRow!.visibility = 'unlisted'
    expect(await (await get(`/es/build/${ID}`)).text()).toContain('property="og:locale" content="es_ES"')
    expect(await (await get(`/pt/build/${ID}`)).text()).toContain('property="og:locale" content="pt_BR"')
    const es = await (await get(`/es/build/${ID}`)).text()
    expect(es).toContain('property="og:locale:alternate" content="en_US"')
    expect(es).not.toContain('property="og:locale:alternate" content="es_ES"')
  })

  it('treats a failed lookup as not public', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network') }))
    expect(await (await get(`/es/build/${ID}`)).text()).not.toContain('prerendered')
  })

  it('never answers 404 because the lookup failed', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network') }))
    expect((await get(`/es/build/${ID}`)).status).toBe(200)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })))
    const res = await get(`/es/build/${ID}`)
    expect(res.status).toBe(200)
    expect(await res.text()).not.toContain('prerendered')
    expect((await get('/u/someone')).status).toBe(200)
  })

  it('serves a build published after the deploy through the app document', async () => {
    const other = '11111111-2222-4333-8444-555555555555'
    const html = await (await get(`/es/build/${other}`)).text()
    expect(html).toContain('<body>app</body>')
  })

  it('gates the .data file the same way', async () => {
    expect((await get(`/es/build/${ID}.data`)).status).toBe(200)
    buildRow!.visibility = 'private'
    expect((await get(`/es/build/${ID}.data`)).status).toBe(404)
  })

  it('serves a prerendered profile only while it exists', async () => {
    expect(await (await get('/u/someone')).text()).toBe(PRERENDERED)
    profileRows = []
    const gone = await get('/u/someone')
    expect(gone.status).toBe(404)
    expect(await gone.text()).not.toContain('prerendered')
  })

  it('never serves the data file of a profile, which the app does not read', async () => {
    expect((await get('/u/someone.data')).status).toBe(404)
    expect((await get('/es/u/someone.data')).status).toBe(404)
  })

  it('serves a prerendered profile only while every build it lists is public', async () => {
    const OTHER = '11111111-2222-4333-8444-555555555555'
    const LISTING = `<html><a href="/build/${OTHER}">One</a><a href="/es/build/${ID}">Two</a><a href="/build/${ID}">Two again</a></html>`
    const asked: string[] = []
    let answer = () => new Response(JSON.stringify([{ id: ID }, { id: OTHER }]))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(url)
      if (u.pathname.endsWith('/profiles')) return new Response(JSON.stringify(profileRows))
      if (u.pathname.endsWith('/builds')) { asked.push(u.search); return answer() }
      return upstream
    }))
    const listing = env({
      ASSETS: {
        fetch: async (req: Request) => new URL(req.url).pathname === '/u/someone'
          ? (req.headers.has('If-None-Match') ? new Response(null, { status: 304 }) : new Response(LISTING, { headers: { 'Content-Type': 'text/html' } }))
          : new Response(FALLBACK, { headers: { 'Content-Type': 'text/html' } }),
      },
    })
    const open = async (headers?: Record<string, string>) => {
      const res = await worker.fetch(new Request('https://dofusforge.com/u/someone', { headers }), listing)
      return { status: res.status, html: await res.text() }
    }
    expect(await open()).toEqual({ status: 200, html: LISTING })
    expect(asked).toEqual([`?id=in.(${OTHER},${ID})&visibility=eq.public&select=id`])

    answer = () => new Response(JSON.stringify([{ id: ID }]))
    for (const headers of [undefined, { 'If-None-Match': '"deploy"' }]) {
      const page = await open(headers)
      expect(page.status).toBe(200)
      expect(page.html).toContain('<body>app</body>')
      expect(page.html).not.toContain(OTHER)
    }
    answer = () => new Response('down', { status: 503 })
    expect((await open()).html).toContain('<body>app</body>')
  })

  it('keeps the redirect of a profile address with a trailing slash', async () => {
    const redirecting = env({ ASSETS: { fetch: async () => new Response(null, { status: 307, headers: { Location: '/u/someone' } }) } })
    const res = await worker.fetch(new Request('https://dofusforge.com/u/someone/'), redirecting)
    expect(res.status).toBe(307)
    expect(res.headers.get('Location')).toBe('/u/someone')
  })

  it('never queries Supabase for an impossible username', async () => {
    const res = await get('/u/a,b)or(x')
    expect(res.status).toBe(404)
    expect(vi.mocked(fetch)).not.toHaveBeenCalled()
  })
})

describe('pages that are all prerendered', () => {
  const FALLBACK = '<html><body>app</body></html>'
  const NOT_FOUND_PAGES: Record<string, string> = Object.fromEntries(['', '/en', '/es', '/fr', '/pt'].map(prefix => [`${prefix}/not-found`, `<html>not found ${prefix || '/'}</html>`]))
  let notFoundBuilt: boolean
  const siteEnv = () => env({
    ASSETS: {
      fetch: async (req: Request) => {
        const path = new URL(req.url).pathname
        if (path === '/__spa-fallback') return new Response(FALLBACK, { headers: { 'Content-Type': 'text/html' } })
        if (path === '/es/sets/gobball-set') return new Response('<html>set</html>', { headers: { 'Content-Type': 'text/html' } })
        if (notFoundBuilt && NOT_FOUND_PAGES[path]) return new Response(NOT_FOUND_PAGES[path], { headers: { 'Content-Type': 'text/html' } })
        // The asset layer applies _headers to its 404s too.
        if (path.startsWith('/assets/')) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=31536000, immutable' } })
        if (/^\/(data|locales)\//.test(path)) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' } })
        return new Response('Not found', { status: 404 })
      },
    },
  })
  const get = (path: string) => worker.fetch(new Request(`https://dofusforge.com${path}`), siteEnv())
  beforeEach(() => { notFoundBuilt = false })

  it.each([
    ['/this-page-does-not-exist', '/'],
    ['/en/nope', '/en'],
    ['/es/sets/nope/deeper', '/es'],
    ['/fr/admin/nope', '/fr'],
    ['/pt/a/b/c', '/pt'],
    ['/esx/nope', '/'],
  ])('answers the unknown path %s with the prerendered not-found page of its language (%s) and 404', async (path, prefix) => {
    notFoundBuilt = true
    const res = await get(path)
    expect(res.status).toBe(404)
    expect(res.headers.get('Content-Type')).toContain('text/html')
    expect(await res.text()).toBe(`<html>not found ${prefix}</html>`)
  })

  it('keeps app routes without their own page on the app document, with 200', async () => {
    notFoundBuilt = true
    for (const path of ['/es/c/some-collection', '/admin/ranks', '/fr/community']) {
      const res = await get(path)
      expect(res.status, path).toBe(200)
      expect(await res.text(), path).toBe(FALLBACK)
    }
  })

  it('keeps a missing set, class or malformed build id on the app document, which routes it to that page', async () => {
    notFoundBuilt = true
    for (const path of ['/sets/nope', '/fr/classes/nope', '/es/build/not-a-uuid']) {
      const res = await get(path)
      expect(res.status, path).toBe(404)
      expect(await res.text(), path).toBe(FALLBACK)
    }
  })

  it('answers a missing file with a plain 404, never a page', async () => {
    notFoundBuilt = true
    const res = await get('/assets/missing-chunk.js')
    expect(res.status).toBe(404)
    expect(await res.text()).toBe('Not found')
  })

  it('never lets a browser keep a missing asset: its 404 is no-store, not immutable', async () => {
    const res = await get('/assets/StreakFrame-CBj3L0Vq.js')
    expect(res.status).toBe(404)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it.each(['/data/equipment-3.8.json', '/locales/xx/translation.json'])('does not let a browser keep a missing data or language file (%s) for a day', async path => {
    const res = await get(path)
    expect(res.status).toBe(404)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('serves an existing set page as is', async () => {
    const res = await get('/es/sets/gobball-set')
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('<html>set</html>')
  })

  it('answers 404 with the app document for a set or class that does not exist', async () => {
    for (const path of ['/sets/nope', '/fr/sets/nope', '/classes/nope', '/pt/classes/nope']) {
      const res = await get(path)
      expect(res.status, path).toBe(404)
      expect(await res.text()).toBe(FALLBACK)
    }
  })

  it('keeps serving the app document with 200 for app routes without their own page', async () => {
    for (const path of ['/c/some-collection', '/fr/c/some-collection', '/admin', '/es/admin/ranks', '/admin/reports']) {
      expect((await get(path)).status, path).toBe(200)
    }
  })

  it.each(['', '/en', '/es', '/fr', '/pt'].map(prefix => `${prefix}/admin/cosmetics`))('serves the cosmetic route %s with 200', async path => {
    const res = await get(path)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe(FALLBACK)
  })

  it.each(['', '/en', '/es', '/fr', '/pt'])('serves the community page under %s with 200', async prefix => {
    const res = await get(`${prefix}/community`)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe(FALLBACK)
  })

  // A page in routes.ts that is neither prerendered nor in CLIENT_ONLY would
  // reach people fine but answer crawlers 404 (/community did, until M197).
  it('answers 200 for every app route that has no prerendered file', async () => {
    const { default: routes } = await import('../../routes.ts')
    const config = readFileSync(join(__dirname, '..', '..', '..', 'react-router.config.ts'), 'utf8')
    const prerendered = config.slice(config.indexOf('const STATIC_PAGES'), config.indexOf('type PublicBuild'))
    const root = routes.find(r => r.id === 'lang-root')!
    const paths = root.children!.map(r => r.path).filter((p): p is string => !!p && p !== '*')
    // Builds and profiles have their own Worker routes, tested above.
    const isPrerendered = (p: string) => (p.includes('/:') ? prerendered.includes(`\`${p.split('/:')[0]}/`) : prerendered.includes(`'${p}'`))
    const clientOnly = paths.filter(p => !/^(build|u)\//.test(p) && !isPrerendered(p))
    expect(clientOnly).toContain('admin')
    // The footer links it from every page: crawlers need its own title and canonical.
    expect(clientOnly).not.toContain('events')
    for (const path of clientOnly) {
      const url = `/${path.replace(/:[a-zA-Z]+/g, 'some-id')}`
      for (const prefix of ['', '/es']) expect((await get(`${prefix}${url}`)).status, `${prefix}${url}`).toBe(200)
    }
  })

  it('answers 404 with the app document for any other unknown path, never a copy of the home page (build without the not-found pages)', async () => {
    for (const path of ['/this-page-does-not-exist', '/Explore', '/classes', '/fr/nope', '/es/xyz', '/en/nope/deeper', '/community/nope', '/admin/nope', '/events/nope', '/es/admin/cosmetics/nope', '/c', '/.well-known/agent']) {
      const res = await get(path)
      expect(res.status, path).toBe(404)
      expect(await res.text()).toBe(FALLBACK)
    }
  })
})

describe('public profile previews', () => {
  const FALLBACK = '<html><head><title>Dofus Forge</title></head><body>app</body></html>'
  let profile: Record<string, unknown> | null
  let summary: Record<string, unknown>
  let tags: Record<string, string>

  const siteEnv = () => env({
    ASSETS: {
      fetch: async (req: Request) => {
        const path = new URL(req.url).pathname
        if (path === '/__spa-fallback') return new Response(FALLBACK, { headers: { 'Content-Type': 'text/html' } })
        if (path === '/u/someone') return new Response('<html>prerendered profile</html>', { headers: { 'Content-Type': 'text/html' } })
        return new Response('Not found', { status: 404 })
      },
    },
  })
  const get = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://dofusforge.com${path}`, init), siteEnv())

  beforeEach(() => {
    renderProfileSvg.mockClear()
    tags = {}
    profile = {
      id: 'u1', username: 'someone', display_name: 'Some One', bio: 'Iop main 🔥', avatar_url: null, banner_url: null,
      exclusive_avatar_slug: null, exclusive_banner_slug: null, frame_mode: 'auto', cosmetic_frame_id: null, followers_count: 4, login_streak_best: 9,
    }
    summary = { build_count: 3, like_count: 7, ranks: [] }
    // Records what each selector was set to, so a test can read the final tags.
    vi.stubGlobal('HTMLRewriter', class {
      private handlers: [string, { element(el: { setInnerContent(v: string): void; setAttribute(k: string, v: string): void }): void }][] = []
      on(selector: string, handler: (typeof this.handlers)[number][1]) { this.handlers.push([selector, handler]); return this }
      async transform(res: Response) {
        for (const [selector, h] of this.handlers) h.element({ setInnerContent: v => { tags[selector] = v }, setAttribute: (_k, v) => { tags[selector] = v }, after() {}, remove() {} } as never)
        return res
      }
    })
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(url)
      if (u.pathname.endsWith('/profiles')) return new Response(JSON.stringify(profile ? [profile] : []))
      if (u.pathname.endsWith('/rpc/get_public_profile_summary')) return new Response(JSON.stringify(summary))
      return upstream
    }))
  })

  it('gives a prerendered profile its name, bio and share card', async () => {
    const res = await get('/es/u/someone')
    expect(res.status).toBe(200)
    expect(tags['title']).toBe('Some One (@someone) | Dofus Forge')
    expect(tags['meta[property="og:description"]']).toBe('Iop main')
    expect(tags['link[rel="canonical"]']).toBe('https://dofusforge.com/es/u/someone')
    expect(tags['meta[property="og:image"]']).toMatch(/^https:\/\/dofusforge\.com\/og\/es\/u\/someone\.png\?v=[0-9a-z]+$/)
    expect(tags['meta[name="twitter:image"]']).toBe(tags['meta[property="og:image"]'])
  })

  it('previews a profile that has no prerendered page too', async () => {
    profile!.username = 'newcomer'
    const res = await get('/u/newcomer')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<body>app</body>')
    expect(tags['meta[property="og:image"]']).toContain('/og/en/u/newcomer.png?v=')
  })

  it('points the preview at a new image when the counts change', async () => {
    await get('/u/someone')
    const before = tags['meta[property="og:image"]']
    summary.build_count = 4
    await get('/u/someone')
    expect(tags['meta[property="og:image"]']).not.toBe(before)
  })

  it('renders the card once per version and again after the counts change', async () => {
    expect((await get('/og/en/u/someone.png?x=1')).status).toBe(200)
    expect((await get('/og/en/u/someone.png?x=2')).status).toBe(200)
    expect(renderProfileSvg).toHaveBeenCalledTimes(1)
    profile!.followers_count = 5
    await get('/og/en/u/someone.png')
    expect(renderProfileSvg).toHaveBeenCalledTimes(2)
  })

  it('stops serving the card once the profile is gone', async () => {
    expect((await get('/og/en/u/someone.png')).status).toBe(200)
    profile = null
    expect((await get('/og/en/u/someone.png')).status).toBe(404)
  })

  it('rejects methods other than GET/HEAD without rendering', async () => {
    expect((await get('/og/en/u/someone.png', { method: 'POST' })).status).toBe(405)
    expect(renderProfileSvg).not.toHaveBeenCalled()
  })
})

describe('community week route', () => {
  const week = (init?: RequestInit) => worker.fetch(new Request('https://dofusforge.com/api/community-week', init), env())

  it('answers from the edge cache, so Supabase is asked once', async () => {
    const fetchMock = vi.fn(async () => new Response('{"week_start":"2026-12-21","creators":[],"streaks":[]}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const first = await week()
    expect(first.status).toBe(200)
    expect(first.headers.get('Content-Type')).toContain('application/json')
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=300')
    expect(await first.json()).toMatchObject({ week_start: '2026-12-21' })
    expect((await week()).status).toBe(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(`${SUPABASE_URL}/rest/v1/rpc/get_community_week`)
  })

  it('never caches a failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })))
    const response = await week()
    expect(response.status).toBe(502)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network') }))
    expect((await week()).status).toBe(502)
    expect(store.size).toBe(0)
  })

  it('only reads', async () => {
    const response = await week({ method: 'POST', body: '{}' })
    expect(response.status).toBe(405)
  })
})

describe('almanax route', () => {
  it('routes /api/almanax to the Almanax proxy, with the security headers', async () => {
    const fetchMock = vi.fn(async () => new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const res = await worker.fetch(new Request('https://dofusforge.com/api/almanax?lang=xx'), env())
    expect(res.status).toBe(400)
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    const down = await worker.fetch(new Request('https://dofusforge.com/api/almanax?lang=fr'), env())
    expect(down.status).toBe(503)
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain('https://api.dofusdu.de/dofus3/v1/fr/almanax?')
  })
})

describe('build preview text from the stored card', () => {
  const SUMMARY = { ap: 12, mp: 6, range: 5, hp: 4250, elements: ['fire', 'air'], set: 'Set de jalató' }
  const KEY = (lang: 'en' | 'es') => buildCardKey(ID, lang, '2026-10-01T00:00:00Z')
  let tags: Record<string, string>
  let heads: Map<string, Record<string, string>>

  const siteEnv = (extra: Record<string, unknown> = {}) => env({
    ASSETS: {
      fetch: async (req: Request) => {
        const path = new URL(req.url).pathname
        if (path === '/__spa-fallback') return new Response('<html>app</html>', { headers: { 'Content-Type': 'text/html' } })
        if (path === `/es/build/${ID}`) return new Response('<html>prerendered build</html>', { headers: { 'Content-Type': 'text/html' } })
        return new Response('Not found', { status: 404 })
      },
    },
    OG_BUCKET: {
      head: vi.fn(async (key: string) => (heads.has(key) ? { customMetadata: heads.get(key) } : null)),
      get: async () => null,
      put: async () => undefined,
    },
    ...extra,
  })
  const get = (path: string, extra?: Record<string, unknown>) => worker.fetch(new Request(`https://dofusforge.com${path}`), siteEnv(extra))

  beforeEach(() => {
    tags = {}
    heads = new Map()
    vi.mocked(getTranslation).mockResolvedValue({ stat_ap: 'PA', stat_mp: 'PM', stat_range: 'Alcance', elem_fire: 'Fuego', elem_air: 'Aire' })
    vi.stubGlobal('HTMLRewriter', class {
      private handlers: [string, { element(el: { setInnerContent(v: string): void; setAttribute(k: string, v: string): void }): void }][] = []
      on(selector: string, handler: (typeof this.handlers)[number][1]) { this.handlers.push([selector, handler]); return this }
      async transform(res: Response) {
        for (const [selector, h] of this.handlers) h.element({ setInnerContent: v => { tags[selector] = v }, setAttribute: (_k, v) => { tags[selector] = v }, after() {}, remove() {} } as never)
        return res
      }
    })
  })
  afterEach(() => vi.mocked(getTranslation).mockResolvedValue({}))

  it('keeps the summary the card drew beside it in the bucket', async () => {
    vi.mocked(buildOgImageData).mockResolvedValueOnce({ summary: SUMMARY } as never)
    const put = vi.fn(async () => undefined)
    await worker.fetch(new Request(`https://dofusforge.com/og/en/${ID}.png`), env({ OG_BUCKET: { get: async () => null, put } }))
    expect(put).toHaveBeenCalledWith(KEY('en'), expect.any(Uint8Array), expect.objectContaining({ customMetadata: { summary: JSON.stringify(SUMMARY) } }))
  })

  it('puts the real numbers in an unlisted build page description, in its language', async () => {
    buildRow!.visibility = 'unlisted'
    heads.set(KEY('es'), { summary: JSON.stringify(SUMMARY) })
    await get(`/es/build/${ID}`)
    const description = tags['meta[property="og:description"]']
    expect(description).toContain('12 PA, 6 PM, 5 Alcance, 4250 HP')
    expect(description).toContain('Fuego / Aire')
    expect(description).toContain('Set de jalató')
    expect(tags['meta[name="description"]']).toBe(description)
    expect(tags['meta[name="twitter:description"]']).toBe(description)
  })

  it('asks search engines to skip an unlisted build, and to list a public one', async () => {
    buildRow!.visibility = 'unlisted'
    const unlisted = await get(`/es/build/${ID}`)
    expect(unlisted.status).toBe(200)
    expect(unlisted.headers.get('X-Robots-Tag')).toBe('noindex')
    expect(tags['meta[name="robots"]']).toBe('noindex, follow')

    tags = {}
    buildRow!.visibility = 'public'
    for (const path of [`/es/build/${ID}`, `/fr/build/${ID}`]) {
      expect((await get(path)).headers.get('X-Robots-Tag'), path).toBeNull()
      expect(tags['title'], path).toBeDefined()
      expect(tags['meta[name="robots"]'], path).toBeUndefined()
    }
  })

  it('gives a prerendered public page the numbers in its description, and keeps its canonical', async () => {
    heads.set(KEY('es'), { summary: JSON.stringify(SUMMARY) })
    const res = await get(`/es/build/${ID}`)
    expect(await res.text()).toBe('<html>prerendered build</html>')
    expect(tags['meta[property="og:description"]']).toContain('12 PA')
    expect(tags['link[rel="canonical"]']).toBeUndefined()
  })

  it('names a prerendered build as it is now, not as it was at deploy time', async () => {
    vi.mocked(getTranslation).mockResolvedValue({ build_detail_seo_title: 'Build de {{class}} (nivel {{level}})', build_detail_seo_description: '{{class}} de nivel {{level}}' })
    Object.assign(buildRow!, { name: 'Ocra aire v2', class_slug: 'cra', level: 199 })
    await get(`/es/build/${ID}`)
    const title = 'Ocra aire v2 | Build de Cra (nivel 199)'
    for (const tag of ['title', 'meta[property="og:title"]', 'meta[name="twitter:title"]', 'meta[property="og:image:alt"]', 'meta[name="twitter:image:alt"]']) expect(tags[tag], tag).toBe(title)
    for (const tag of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) expect(tags[tag], tag).toBe('Cra de nivel 199')
  })

  it('points a prerendered page at the card of the build as it is now, not as it was at deploy time', async () => {
    buildRow!.updated_at = '2026-10-05T00:00:00Z'
    await get(`/es/build/${ID}`)
    const image = tags['meta[property="og:image"]']
    expect(image).toMatch(new RegExp(`^https://dofusforge\\.com/og/es/${ID}\\.png\\?v=${Date.parse('2026-10-05T00:00:00Z')}-`))
    expect(tags['meta[name="twitter:image"]']).toBe(image)
  })

  it('names the same card version on the page and on the image route', async () => {
    buildRow!.visibility = 'unlisted'
    await get(`/es/build/${ID}`)
    const image = new URL(tags['meta[property="og:image"]'])
    const put = vi.fn(async () => undefined)
    const fetchMock = vi.mocked(fetch)
    fetchMock.mockClear()
    await worker.fetch(new Request(image), env({ OG_BUCKET: { get: async () => null, put } }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(put).toHaveBeenCalledWith(KEY('es'), expect.any(Uint8Array), expect.anything())
    expect(store.has(image.toString())).toBe(true)
  })

  it('keeps the generic text when the card was never rendered or its summary is not ours', async () => {
    buildRow!.visibility = 'unlisted'
    await get(`/es/build/${ID}`)
    expect(tags['meta[property="og:description"]']).not.toContain('PA')
    heads.set(KEY('es'), { summary: '{"ap":"<script>"}' })
    await get(`/es/build/${ID}`)
    expect(tags['meta[property="og:description"]']).not.toContain('script')
  })

  it('serves the page with the generic text when the bucket fails', async () => {
    const res = await get(`/es/build/${ID}`, { OG_BUCKET: { head: async () => { throw new Error('R2 down') } } })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('<html>prerendered build</html>')
    expect(tags['meta[property="og:description"]']).not.toContain('PA')
    expect(tags['meta[property="og:image"]']).toContain(`/og/es/${ID}.png?v=`)
  })

  it('reads the bucket while the page file is fetched, not after it', async () => {
    // head() only answers once the page file was asked for: run one after the other, this never finishes.
    let assetsAsked!: () => void
    const asked = new Promise<void>(resolve => { assetsAsked = resolve })
    const base = siteEnv() as unknown as { ASSETS: { fetch(req: Request): Promise<Response> } }
    const ASSETS = { fetch: (req: Request) => { assetsAsked(); return base.ASSETS.fetch(req) } }
    const head = vi.fn(async () => { await asked; return { customMetadata: { summary: JSON.stringify(SUMMARY) } } })
    const res = await get(`/es/build/${ID}`, { OG_BUCKET: { head }, ASSETS })
    expect(await res.text()).toBe('<html>prerendered build</html>')
    expect(head).toHaveBeenCalledTimes(1)
    expect(tags['meta[property="og:description"]']).toContain('12 PA')
  })

  it('never reads a summary for a private build', async () => {
    buildRow!.visibility = 'private'
    heads.set(KEY('es'), { summary: JSON.stringify(SUMMARY) })
    const head = vi.fn(async () => ({ customMetadata: { summary: JSON.stringify(SUMMARY) } }))
    const res = await get(`/es/build/${ID}`, { OG_BUCKET: { head } })
    expect(res.status).toBe(404)
    expect(head).not.toHaveBeenCalled()
    expect(tags).toEqual({})
  })
})

describe('streamer link (/u/<name>/stuff)', () => {
  const PIN = '7c0d1f2e-3a4b-4c5d-8e6f-0123456789ab'
  let profileRow: Record<string, unknown> | null
  let pinnedRow: Record<string, unknown> | null
  let profileStatus: number
  const calls: string[] = []

  const siteEnv = () => env({
    ASSETS: {
      fetch: async (req: Request) => new URL(req.url).pathname === '/__spa-fallback'
        ? new Response('<html>app</html>', { headers: { 'Content-Type': 'text/html' } })
        : new Response('Not found', { status: 404 }),
    },
  })
  const get = (path: string, init?: RequestInit) => worker.fetch(new Request(`https://dofusforge.com${path}`, init), siteEnv())
  const target = async (path: string) => {
    const res = await get(path)
    return { status: res.status, location: res.headers.get('Location'), cache: res.headers.get('Cache-Control') }
  }

  beforeEach(() => {
    calls.length = 0
    profileStatus = 200
    profileRow = { id: 'u1', pinned_build_id: PIN }
    pinnedRow = { id: PIN, user_id: 'u1', visibility: 'public', moderation_hidden: false }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(url)
      const u = new URL(url)
      if (u.pathname.endsWith('/profiles')) return new Response(JSON.stringify(profileRow ? [profileRow] : []), { status: profileStatus })
      if (u.pathname.endsWith('/builds')) return new Response(JSON.stringify(pinnedRow ? [pinnedRow] : []))
      return upstream
    }))
  })

  it('sends a visitor to the pinned build, in the language of the link, with a short cache', async () => {
    expect(await target('/es/u/someone/stuff')).toEqual({ status: 302, location: `https://dofusforge.com/es/build/${PIN}`, cache: 'public, max-age=60' })
    expect((await target('/u/someone/stuff')).location).toBe(`https://dofusforge.com/build/${PIN}`)
    expect((await target('/pt/u/someone/stuff/')).location).toBe(`https://dofusforge.com/pt/build/${PIN}`)
  })

  it('opens an unlisted pinned build: pinning it is how the owner shares it', async () => {
    pinnedRow!.visibility = 'unlisted'
    expect((await target('/fr/u/someone/stuff')).location).toBe(`https://dofusforge.com/fr/build/${PIN}`)
  })

  it('falls back to the profile when nothing is pinned', async () => {
    profileRow!.pinned_build_id = null
    expect(await target('/es/u/someone/stuff')).toEqual({ status: 302, location: 'https://dofusforge.com/es/u/someone', cache: 'public, max-age=60' })
  })

  it.each([
    ['private', { visibility: 'private' }],
    ['hidden by moderation', { visibility: 'public', moderation_hidden: true }],
    ['owned by someone else', { user_id: 'u2' }],
  ])('ignores a pinned build that is %s', async (_label, change) => {
    Object.assign(pinnedRow!, change)
    expect((await target('/u/someone/stuff')).location).toBe('https://dofusforge.com/u/someone')
  })

  it('ignores a pinned build that was deleted or that RLS no longer returns', async () => {
    pinnedRow = null
    expect((await target('/u/someone/stuff')).location).toBe('https://dofusforge.com/u/someone')
  })

  it('ignores a stored pin that is not a build id, without querying it', async () => {
    profileRow!.pinned_build_id = 'https://evil.example'
    expect((await target('/u/someone/stuff')).location).toBe('https://dofusforge.com/u/someone')
    expect(calls.some(c => new URL(c).pathname.endsWith('/builds'))).toBe(false)
  })

  it('sends an unknown player to their profile path, which answers 404 as today', async () => {
    profileRow = null
    expect((await target('/es/u/nobody/stuff')).location).toBe('https://dofusforge.com/es/u/nobody')
  })

  it('falls back to the profile, uncached, when the lookup fails', async () => {
    profileStatus = 503
    expect(await target('/u/someone/stuff')).toEqual({ status: 302, location: 'https://dofusforge.com/u/someone', cache: 'no-store' })
  })

  it.each([
    '/u/someone/stuff?to=https://evil.example',
    '/u/someone/stuff?next=//evil.example&redirect=%2F%2Fevil.example',
    '/u/someone/stuff//evil.example',
    '/u/someone/stuff/https:%2F%2Fevil.example',
    '/u/someone/stuff/%2F%2Fevil.example/..',
  ])('never leaves the site, whatever the query or extra path says: %s', async path => {
    const { status, location } = await target(path)
    expect(status).toBe(302)
    expect(location).toBe(`https://dofusforge.com/build/${PIN}`)
  })

  it('ignores the Host-like headers a request carries', async () => {
    const res = await worker.fetch(new Request('https://dofusforge.com/u/someone/stuff', { headers: { 'X-Forwarded-Host': 'evil.example', Referer: 'https://evil.example' } }), siteEnv())
    expect(new URL(res.headers.get('Location')!).origin).toBe('https://dofusforge.com')
  })

  it.each([
    '/u/%2F%2Fevil.example/stuff',
    '/u/..%2F..%2Fevil/stuff',
    '/u/a%2Fb/stuff',
    '/u/%E0%A4%A/stuff',
    '/u/EVIL.example/stuff',
    '/u/x/stuff',
  ])('answers 404 without a redirect for a name no account can have: %s', async path => {
    const res = await get(path)
    expect(res.status).toBe(404)
    expect(res.headers.get('Location')).toBeNull()
    expect(calls).toHaveLength(0)
  })

  it('rejects methods other than GET/HEAD', async () => {
    expect((await get('/u/someone/stuff', { method: 'POST' })).status).toBe(405)
  })

  it('keeps the link out of search results', async () => {
    expect((await get('/u/someone/stuff')).headers.get('X-Robots-Tag')).toBe('noindex')
  })
})

describe('short build links (/b/<code>)', () => {
  const CODE = 'aB3dE9xQ'
  // What the database holds: code -> the build it names, with its state.
  let builds: Record<string, { id: string; visibility: 'public' | 'unlisted' | 'private'; hidden?: boolean } | undefined>
  let rpcStatus: number
  const asked: string[] = []

  beforeEach(() => {
    builds = { [CODE]: { id: ID, visibility: 'public' } }
    rpcStatus = 200
    asked.length = 0
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const u = new URL(url)
      asked.push(u.pathname + u.search)
      if (rpcStatus !== 200) return new Response('{}', { status: rpcStatus })
      // Mirrors resolve_build_short_code(): nothing for private or hidden builds.
      const b = builds[u.searchParams.get('p_code') ?? '']
      const id = b && b.visibility !== 'private' && !b.hidden ? b.id : null
      return new Response(JSON.stringify(id), { status: 200 })
    }))
  })

  const shortEnv = () => env({
    ASSETS: { fetch: async (req: Request) => new URL(req.url).pathname === '/__spa-fallback'
      ? new Response('<html>app</html>', { headers: { 'Content-Type': 'text/html' } })
      : new Response('Not found', { status: 404 }) },
  })
  const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
    worker.fetch(new Request(`https://dofusforge.com${path}`, { headers, method, redirect: 'manual' }), shortEnv())

  it('redirects a public build to its page, in English by default', async () => {
    const res = await get(`/b/${CODE}`)
    expect(res.status).toBe(302)
    expect(res.headers.get('Location')).toBe(`/build/${ID}`)
    expect(res.headers.get('Vary')).toBe('Accept-Language')
    expect(res.headers.get('Cache-Control')).toBe('private, max-age=300')
    expect(asked).toEqual([`/rest/v1/rpc/resolve_build_short_code?p_code=${CODE}`])
  })

  it('follows the browser language when the link has no prefix', async () => {
    expect((await get(`/b/${CODE}`, { 'Accept-Language': 'fr-CA,fr;q=0.9,en;q=0.8' })).headers.get('Location')).toBe(`/fr/build/${ID}`)
    expect((await get(`/b/${CODE}`, { 'Accept-Language': 'de-DE,de;q=0.9,pt-BR;q=0.7,es;q=0.8' })).headers.get('Location')).toBe(`/es/build/${ID}`)
    expect((await get(`/b/${CODE}`, { 'Accept-Language': 'de,ja' })).headers.get('Location')).toBe(`/build/${ID}`)
  })

  it('keeps an explicit language prefix over the browser language', async () => {
    const res = await get(`/pt/b/${CODE}`, { 'Accept-Language': 'fr' })
    expect(res.headers.get('Location')).toBe(`/pt/build/${ID}`)
    expect(res.headers.get('Vary')).toBeNull()
  })

  it('lets an unlisted build through, like its own link', async () => {
    builds[CODE] = { id: ID, visibility: 'unlisted' }
    expect((await get(`/es/b/${CODE}`)).headers.get('Location')).toBe(`/es/build/${ID}`)
  })

  it.each([
    ['private', { id: ID, visibility: 'private' as const }],
    ['hidden by moderation', { id: ID, visibility: 'public' as const, hidden: true }],
    ['deleted', undefined],
  ])('never redirects to a %s build: the not-found page with 404', async (_label, row) => {
    builds[CODE] = row
    const res = await get(`/b/${CODE}`)
    expect(res.status).toBe(404)
    expect(res.headers.get('Location')).toBeNull()
    expect(await res.text()).toBe('<html>app</html>')
  })

  it('ignores the query string and anything after the code', async () => {
    for (const path of [`/b/${CODE}?to=https://evil.example`, `/b/${CODE}/https://evil.example`, `/b/${CODE}/..%2F..%2Fevil`, `/b/${CODE}?next=//evil.example`]) {
      const res = await get(path)
      expect(res.status, path).toBe(302)
      expect(res.headers.get('Location'), path).toBe(`/build/${ID}`)
    }
  })

  it.each([
    '/b/', '/b/abc', `/b/${CODE}x`, '/b/%2F%2Fevil.example', '/b/..', '/b/%5C%5Cevil.ex', '/b/evil.exa',
    `/b/${'a'.repeat(500)}`, '/b/aB3d%20E9x', '/b/aB3dE9x%00',
  ])('rejects a malformed code without asking the database: %s', async path => {
    builds[path.slice(3)] = { id: ID, visibility: 'public' }
    const res = await get(path)
    expect(res.status).toBe(404)
    expect(res.headers.get('Location')).toBeNull()
    expect(asked).toEqual([])
  })

  it('never builds a Location from anything but a uuid the database returned', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify('//evil.example'), { status: 200 })))
    const res = await get(`/b/${CODE}`)
    expect(res.status).toBe(404)
    expect(res.headers.get('Location')).toBeNull()
  })

  it('does not read a failed lookup as a missing build', async () => {
    rpcStatus = 500
    const res = await get(`/b/${CODE}`)
    expect(res.status).toBe(503)
    expect(res.headers.get('Location')).toBeNull()
  })

  it('answers only GET and HEAD', async () => {
    expect((await get(`/b/${CODE}`, {}, 'HEAD')).status).toBe(302)
    expect((await get(`/b/${CODE}`, {}, 'POST')).status).toBe(405)
  })

  it('runs the Worker first for short links (wrangler.jsonc)', () => {
    const config = readFileSync(join(__dirname, '..', '..', '..', 'wrangler.jsonc'), 'utf8')
    expect(config).toContain('"/b/*", "/*/b/*"')
  })
})

describe('resilience', () => {
  const get = (path: string, extra: Record<string, unknown> = {}, init?: RequestInit) => worker.fetch(new Request(`https://dofusforge.com${path}`, init), env(extra))
  const throwingBucket = { get: async () => { throw new Error('R2 down') } }
  // R2 answers a failed precondition with the object minus its body.
  const conditionalBucket = (etag: string) => ({
    get: vi.fn(async (_key: string, options?: { onlyIf?: Headers }) => {
      const meta = { httpEtag: etag }
      return options?.onlyIf?.get('If-None-Match') === etag ? meta : { ...meta, body: new Response('data').body }
    }),
  })

  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
  afterEach(() => vi.mocked(console.error).mockRestore())

  it('answers a profile path with malformed percent-encoding with the 404 page, not an exception', async () => {
    const fetchMock = vi.mocked(fetch)
    for (const path of ['/u/%E0', '/es/u/%E0%A4%A', '/u/%E0.data']) {
      const res = await get(path)
      expect(res.status).toBe(404)
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('answers 503 no-store when R2 fails on a character asset', async () => {
    const res = await get('/char/cra/anim.json', { ASSETS_BUCKET: throwingBucket })
    expect(res.status).toBe(503)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
  })

  it('answers 503 no-store when R2 fails on an item icon, without going upstream', async () => {
    const res = await get('/img/item/1-128.png', { ASSETS_BUCKET: throwingBucket })
    expect(res.status).toBe(503)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(fetch).not.toHaveBeenCalled()
    expect(store.size).toBe(0)
  })

  it('answers 500 no-store with security headers when anything else throws', async () => {
    const res = await get('/some/page', { ASSETS: { fetch: async () => { throw new Error('assets down') } } })
    expect(res.status).toBe(500)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(console.error).toHaveBeenCalled()
  })

  it('answers 304 for a character asset the browser already has, 200 otherwise', async () => {
    const bucket = conditionalBucket('"e1"')
    const hit = await get('/char/cra/anim.json', { ASSETS_BUCKET: bucket }, { headers: { 'If-None-Match': '"e1"' } })
    expect(hit.status).toBe(304)
    expect(hit.body).toBeNull()
    expect(hit.headers.get('ETag')).toBe('"e1"')
    expect(hit.headers.get('Cache-Control')).toBe('public, max-age=86400, stale-while-revalidate=604800')
    const miss = await get('/char/cra/anim.json', { ASSETS_BUCKET: bucket }, { headers: { 'If-None-Match': '"old"' } })
    expect(miss.status).toBe(200)
    expect(await miss.text()).toBe('data')
    expect(bucket.get.mock.calls[0][1]?.onlyIf).toBeInstanceOf(Headers)
  })

  it('answers 304 for an item icon the browser already has', async () => {
    const res = await get('/img/item/1-128.png', { ASSETS_BUCKET: conditionalBucket('"i1"') }, { headers: { 'If-None-Match': '"i1"' } })
    expect(res.status).toBe(304)
    expect(res.headers.get('ETag')).toBe('"i1"')
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=604800, immutable')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('caches a confirmed item icon miss briefly, so the next view stays off the upstream', async () => {
    const fetchMock = vi.fn(async () => new Response('missing', { status: 404 }))
    vi.stubGlobal('fetch', fetchMock)
    const first = await get('/img/item/1-128.png')
    expect(first.status).toBe(404)
    expect(first.headers.get('Cache-Control')).toBe('public, max-age=300')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const second = await get('/img/item/1-128.png')
    expect(second.status).toBe(404)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('caches an upstream item icon hit at the edge', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png' } }))
    vi.stubGlobal('fetch', fetchMock)
    expect((await get('/img/item/7-64.png')).status).toBe(200)
    const again = await get('/img/item/7-64.png')
    expect(again.status).toBe(200)
    expect(again.headers.get('Content-Type')).toBe('image/png')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never caches an upstream timeout or error as a miss', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('timed out', 'TimeoutError') }))
    const timedOut = await get('/img/item/1-64.png')
    expect(timedOut.status).toBe(404)
    expect(timedOut.headers.get('Cache-Control')).toBe('no-store')
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 502 })))
    const failed = await get('/img/item/1-64.png')
    expect(failed.status).toBe(502)
    expect(failed.headers.get('Cache-Control')).toBe('no-store')
    expect(store.size).toBe(0)
  })

  it('gives the community week lookup a timeout', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}'))
    vi.stubGlobal('fetch', fetchMock)
    await get('/api/community-week')
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
  })
})
