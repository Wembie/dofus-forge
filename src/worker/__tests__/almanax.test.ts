import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import upstreamDays from '../../features/almanax/__tests__/fixtures/dofusdude-almanax-en.json'
import { almanaxBackupKey, almanaxCacheKey, secondsUntilChange, serveAlmanax } from '../almanax.ts'

// 2026-12-28 10:00 in Paris (UTC+1): 14 h until the next change.
const NOW = Date.parse('2026-12-28T09:00:00Z')
const ORIGIN = 'https://dofusforge.com'

const store = new Map<string, Response>()
const bucket = new Map<string, string>()
let fetchMock: ReturnType<typeof vi.fn>

const r2 = {
  get: vi.fn(async (key: string) => (bucket.has(key) ? { json: async () => JSON.parse(bucket.get(key)!) } : null)),
  put: vi.fn(async (key: string, body: string) => { bucket.set(key, body) }),
}
const env = (withBucket = true) => ({ OG_BUCKET: withBucket ? r2 : undefined }) as never
const get = (query = '', init?: RequestInit, now = NOW, withBucket = true) =>
  serveAlmanax(new Request(`${ORIGIN}/api/almanax${query}`, init), env(withBucket), undefined, now)

beforeEach(() => {
  store.clear()
  bucket.clear()
  r2.get.mockClear()
  r2.put.mockClear()
  vi.stubGlobal('caches', {
    default: {
      match: async (req: Request) => store.get(req.url)?.clone(),
      put: async (req: Request, res: Response) => { store.set(req.url, res) },
    },
  })
  fetchMock = vi.fn(async () => new Response(JSON.stringify(upstreamDays), { headers: { 'Content-Type': 'application/json' } }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('/api/almanax', () => {
  it('asks DofusDude for 30 days from the Paris day, in the requested language', async () => {
    const res = await get('?lang=fr&days=7')
    expect(res.status).toBe(200)
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.origin + url.pathname).toBe('https://api.dofusdu.de/dofus3/v1/fr/almanax')
    expect(url.searchParams.get('range[from]')).toBe('2026-12-28')
    expect(url.searchParams.get('range[to]')).toBe('2027-01-26')
    expect(url.searchParams.get('timezone')).toBe('Europe/Paris')
  })

  it('answers a tiny normalized payload cut to the requested days', async () => {
    const body = await (await get('?lang=en&days=3')).json()
    expect(body).toMatchObject({ lang: 'en', from: '2026-12-28', nextChange: Date.parse('2026-12-28T23:00:00Z') })
    expect(body.stale).toBeUndefined()
    expect(body.days.map((d: { date: string }) => d.date)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30'])
    expect(body.days[0]).toEqual({
      date: '2026-12-28',
      item: { id: 7381, name: 'Kaokurimono', subtype: 'resources', icon: '/img/item/164737-128.png' },
      quantity: 3,
      bonus: { type: 'greedy-perceptors', name: 'Greedy Perceptors', description: expect.stringContaining('Perceptors') },
      kamas: 15436,
    })
  })

  it('is cached at the edge until the next Paris midnight, one upstream call per language and day', async () => {
    const first = await get('?lang=en&days=7')
    expect(first.headers.get('Cache-Control')).toBe(`public, max-age=${14 * 3600}`)
    expect(first.headers.get('Content-Type')).toContain('application/json')
    expect([...store.keys()]).toEqual([almanaxCacheKey(ORIGIN, 'en', '2026-12-28').url])
    // Any days value, any later time that day: served from the cache.
    const later = await get('?lang=en&days=30', undefined, NOW + 3600_000)
    expect((await later.json()).days).toHaveLength(10)
    expect(later.headers.get('Cache-Control')).toBe(`public, max-age=${13 * 3600}`)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    // Another language is its own entry.
    await get('?lang=es')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('starts a new entry after midnight (a new key), whatever is still cached', async () => {
    await get('?lang=en')
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(upstreamDays.slice(1)), { headers: { 'Content-Type': 'application/json' } }))
    const next = await (await get('?lang=en', undefined, Date.parse('2026-12-28T23:00:30Z'))).json()
    expect(next.from).toBe('2026-12-29')
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('counts the TTL across the DST change and never stores a near-zero lifetime', () => {
    expect(secondsUntilChange(Date.parse('2027-03-28T12:00:00Z'))).toBe(10 * 3600) // 14:00 CEST → 22:00Z
    expect(secondsUntilChange(Date.parse('2027-10-31T12:00:00Z'))).toBe(11 * 3600) // 13:00 CET → 23:00Z
    expect(secondsUntilChange(Date.parse('2026-12-28T22:59:59Z'))).toBe(30)
  })

  it('keeps each fresh window in R2', async () => {
    await get('?lang=pt')
    expect(r2.put).toHaveBeenCalledWith(almanaxBackupKey('pt'), expect.any(String), expect.anything())
    expect(JSON.parse(bucket.get('almanax/pt.json')!).days).toHaveLength(10)
  })

  it('serves the R2 copy, marked stale and briefly cached, when DofusDude fails', async () => {
    await get('?lang=en')
    store.clear()
    fetchMock.mockImplementation(async () => new Response('down', { status: 503 }))
    // The next day: the copy starts yesterday, so it is cut to today onwards.
    const res = await get('?lang=en&days=30', undefined, NOW + 24 * 3600_000)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.stale).toBe(true)
    expect(body.days[0].date).toBe('2026-12-29')
    expect(body.days).toHaveLength(9)
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    expect(r2.put).toHaveBeenCalledTimes(1) // a stale copy is not written back
    // A cached stale copy keeps its short browser lifetime.
    const again = await get('?lang=en', undefined, NOW + 24 * 3600_000 + 1000)
    expect(again.headers.get('Cache-Control')).toBe('public, max-age=300')
  })

  it('also falls back on a network error or a timeout', async () => {
    bucket.set('almanax/en.json', JSON.stringify({ days: JSON.parse(JSON.stringify((await (await get('?lang=en&days=30')).json()).days)) }))
    store.clear()
    fetchMock.mockImplementation(async () => { throw new DOMException('timed out', 'TimeoutError') })
    expect((await (await get('?lang=en')).json()).stale).toBe(true)
  })

  it('answers 503 without caching when there is neither upstream nor a copy', async () => {
    fetchMock.mockImplementation(async () => new Response('down', { status: 500 }))
    const res = await get('?lang=en', undefined, NOW, false)
    expect(res.status).toBe(503)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(await res.json()).toEqual({ error: 'unavailable' })
    expect(store.size).toBe(0)
  })

  it('treats an upstream window that does not start today as a failure', async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(upstreamDays.slice(3)), { headers: { 'Content-Type': 'application/json' } }))
    expect((await get('?lang=en', undefined, NOW, false)).status).toBe(503)
  })

  it('rejects unknown languages and clamps days', async () => {
    const bad = await get('?lang=de')
    expect(bad.status).toBe(400)
    expect(fetchMock).not.toHaveBeenCalled()
    expect((await (await get('?lang=en&days=0')).json()).days).toHaveLength(1)
    expect((await (await get('?lang=en&days=500')).json()).days).toHaveLength(10)
    expect((await (await get('?lang=en')).json()).days).toHaveLength(7)
  })

  it('only reads', async () => {
    const res = await get('?lang=en', { method: 'POST', body: '{}' })
    expect(res.status).toBe(405)
    expect(res.headers.get('Allow')).toBe('GET, HEAD')
  })
})
