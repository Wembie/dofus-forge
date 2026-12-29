import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.resetModules() })
beforeEach(() => { vi.resetModules() })

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 })

describe('game data fetches', () => {
  it('turns a stalled download into an error the page can retry', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => new Promise((_, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
    })))
    const { loadIndex, DATA_TIMEOUT_MS } = await import('../loaders.ts')
    const pending = loadIndex('en', 'v1')
    const caught = pending.catch(e => e)
    await vi.advanceTimersByTimeAsync(DATA_TIMEOUT_MS + 1)
    expect(await caught).toBeInstanceOf(Error)
  })

  it('keeps English and the current language, drops other languages and old versions', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { urls.push(url); return json([]) }))
    const { loadIndex, pruneDataCache } = await import('../loaders.ts')
    await loadIndex('en', 'v1'); await loadIndex('fr', 'v1'); await loadIndex('es', 'v1'); await loadIndex('es', 'v0')
    pruneDataCache('es', 'v1')
    urls.length = 0
    await loadIndex('en', 'v1'); await loadIndex('es', 'v1')
    expect(urls).toEqual([])
    await loadIndex('fr', 'v1'); await loadIndex('es', 'v0')
    expect(urls.map(u => u.replace(/^.*data\//, ''))).toEqual(['fr/index.json?v=v1', 'es/index.json?v=v0'])
  })

  it('asks for spells with the game version, so an update is not served from cache', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      urls.push(url)
      return url.includes('version.json') ? json({ gameVersion: '3.8.4.9', generatedAt: 'x' }) : json({ classSlug: 'iop', spells: [] })
    }))
    const { fetchSpells } = await import('../spellLoaders.ts')
    await fetchSpells('en', 'iop')
    expect(urls.some(u => u.endsWith('data/en/spells/iop.json?v=3.8.4.9'))).toBe(true)
  })
})
