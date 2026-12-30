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

  /** A response whose body arrives in pieces, `every` ms apart; `stallAfter` pieces in, it stops. */
  const slowFetch = (parts: string[], every: number, stallAfter = Infinity) => vi.fn(async (_url: string, init?: RequestInit) => {
    let sent = 0
    return new Response(new ReadableStream({
      start(controller) { init?.signal?.addEventListener('abort', () => controller.error(new DOMException('aborted', 'AbortError'))) },
      async pull(controller) {
        if (sent === stallAfter) return new Promise<void>(() => {})
        await new Promise(r => setTimeout(r, every))
        if (sent < parts.length) controller.enqueue(new TextEncoder().encode(parts[sent++]))
        else controller.close()
      },
    }))
  })

  it('lets a slow download finish as long as data keeps arriving', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', slowFetch(['[{"id"', ':1}', ',{"id":2}]'], 20_000))
    const { loadIndex } = await import('../loaders.ts')
    const pending = loadIndex('en', 'v1')
    await vi.advanceTimersByTimeAsync(90_000)
    expect(await pending).toEqual([{ id: 1 }, { id: 2 }])
  })

  it('gives up on a download that stops half-way', async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', slowFetch(['[{"id"', ':1}]'], 1_000, 1))
    const { loadIndex, DATA_TIMEOUT_MS } = await import('../loaders.ts')
    const caught = loadIndex('en', 'v1').catch(e => e)
    await vi.advanceTimersByTimeAsync(DATA_TIMEOUT_MS + 2_000)
    expect(await caught).toMatchObject({ name: 'AbortError' })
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

  it('asks for every file with the data hash this JS was built with, never the cached version.json', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      urls.push(url.replace(/^.*data\//, ''))
      return json(url.includes('/spells/') ? { classSlug: 'iop', spells: [] } : url.includes('dracorunes') ? { items: [] } : [])
    }))
    const { useDataStore } = await import('../../store/dataStore.ts')
    const { loadClassGear } = await import('../../features/workshop/recommendedBuild.ts')
    await useDataStore.getState().load('es')
    await useDataStore.getState().loadSpells('es', 'iop')
    await loadClassGear()
    expect(useDataStore.getState().error).toBeNull()
    for (const file of ['en/index.json', 'es/equipment.json', 'es/sets.json', 'es/dracorunes.json', 'class-names.json', 'es/spells/iop.json', 'class-gear.json']) {
      expect(urls).toContain(`${file}?v=${__DATA_REV__}`)
    }
    expect(urls.filter(u => !u.endsWith(`?v=${__DATA_REV__}`))).toEqual([])
  })

  it('reuses a prefetched download for the parse instead of fetching again', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { urls.push(url); return json([{ id: url.includes('/es/') ? 7 : 0 }]) }))
    const { prefetchLocalized, loadIndex, loadEquipment, loadSets } = await import('../loaders.ts')
    prefetchLocalized('es', 'v1')
    expect(urls.map(u => u.replace(/^.*data\//, ''))).toEqual(['es/index.json?v=v1', 'es/equipment.json?v=v1', 'es/sets.json?v=v1'])
    expect(await loadIndex('es', 'v1')).toEqual([{ id: 7 }])
    await loadEquipment('es', 'v1'); await loadSets('es', 'v1')
    prefetchLocalized('es', 'v1')
    expect(urls).toHaveLength(3)
  })

  it('forgets a failed prefetch without an unhandled rejection, and fetches the file when it is loaded', async () => {
    const unhandled = vi.fn()
    process.on('unhandledRejection', unhandled)
    try {
      let calls = 0
      vi.stubGlobal('fetch', vi.fn(async () => { calls++; if (calls <= 3) throw new TypeError('offline'); return json([]) }))
      const { prefetchLocalized, loadIndex } = await import('../loaders.ts')
      prefetchLocalized('pt', 'v1')
      await new Promise(r => setTimeout(r, 0))
      expect(await loadIndex('pt', 'v1')).toEqual([])
      await new Promise(r => setTimeout(r, 0))
      expect(unhandled).not.toHaveBeenCalled()
    } finally {
      process.off('unhandledRejection', unhandled)
    }
  })

  it.each([
    ['the connection drops', () => { throw new TypeError('Failed to fetch') }],
    ['the localized files answer 503', () => new Response('', { status: 503 })],
  ])('recovers with a single retry after %s', async (_, broken) => {
    let down = true
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (down && url.includes('/es/')) return broken()
      return json(url.includes('dracorunes') ? { items: [] } : [])
    }))
    const { useDataStore } = await import('../../store/dataStore.ts')
    await useDataStore.getState().load('es')
    expect(useDataStore.getState().error).not.toBeNull()
    down = false
    await useDataStore.getState().retry()
    expect(useDataStore.getState().error).toBeNull()
  })

  it('drops prefetched downloads for another language or version', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string) => { urls.push(url); return json([]) }))
    const { prefetchLocalized, pruneDataCache, loadIndex } = await import('../loaders.ts')
    prefetchLocalized('fr', 'v1')
    pruneDataCache('es', 'v1')
    urls.length = 0
    await loadIndex('fr', 'v1')
    expect(urls).toHaveLength(1)
  })
})
