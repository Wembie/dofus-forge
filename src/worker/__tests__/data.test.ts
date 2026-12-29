import { describe, it, expect, vi, afterEach } from 'vitest'
import { ICON_CACHE_LIMIT, iconCacheSize, toDataUri } from '../data.ts'

afterEach(() => vi.unstubAllGlobals())

const spaFallback = { fetch: async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }) } as unknown as Fetcher

describe('toDataUri', () => {
  it('reads item icons from the bucket instead of the static assets', async () => {
    const bucket = { get: async (key: string) => (key === 'items/7-128.png' ? { arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer } : null) } as unknown as R2Bucket
    await expect(toDataUri(spaFallback, 'https://x', '/img/item/7-128.png', bucket)).resolves.toBe('data:image/png;base64,iVBORw==')
    await expect(toDataUri(spaFallback, 'https://x', '/img/item/8-128.png', bucket)).resolves.toBeUndefined()
  })

  it('never inlines a non-image response (the SPA fallback page) as an icon', async () => {
    await expect(toDataUri(spaFallback, 'https://x', '/data/stats-og/missing.png')).resolves.toBeUndefined()
  })

  it('gives a remote icon five seconds before treating it as missing', async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }))
    vi.stubGlobal('fetch', fetchMock)
    const timeout = vi.spyOn(AbortSignal, 'timeout')
    await expect(toDataUri(spaFallback, 'https://x', 'https://api.dofusdu.de/dofus3/v1/img/item/timeout-test.png')).resolves.toBe('data:image/png;base64,AQ==')
    expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal)
    expect(timeout).toHaveBeenCalledWith(5000)
    timeout.mockRestore()
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('timed out', 'TimeoutError') }))
    await expect(toDataUri(spaFallback, 'https://x', 'https://api.dofusdu.de/dofus3/v1/img/item/hung.png')).resolves.toBeUndefined()
  })

  it('keeps at most ICON_CACHE_LIMIT icons, dropping the least recently used', async () => {
    const asked: string[] = []
    const assets = { fetch: async (req: Request) => { asked.push(new URL(req.url).pathname); return new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }) } } as unknown as Fetcher
    const icon = (i: number) => `/data/lru/${i}.png`
    await toDataUri(assets, 'https://x', icon(0))
    await toDataUri(assets, 'https://x', icon(1))
    for (let i = 2; i < ICON_CACHE_LIMIT + 50; i++) {
      await toDataUri(assets, 'https://x', icon(i))
      // Icon 0 stays in use, so it is never the oldest.
      if (i % 100 === 0) await toDataUri(assets, 'https://x', icon(0))
    }
    expect(iconCacheSize()).toBe(ICON_CACHE_LIMIT)
    asked.length = 0
    await toDataUri(assets, 'https://x', icon(0))
    await toDataUri(assets, 'https://x', icon(1))
    expect(asked).toEqual([icon(1)])
  })
})
