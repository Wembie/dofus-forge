import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCosmeticCatalog } from './cosmeticCatalogFile.ts'

const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { vi.restoreAllMocks() })

describe('cosmetic catalog file', () => {
  it('holds what the database answered, read once', async () => {
    const items = [{ id: 'frame_gold' }], fetcher = answer(items)
    expect(JSON.parse(await buildCosmeticCatalog('https://db.test', 'key', fetcher))).toEqual({ items })
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith('https://db.test/rest/v1/rpc/cosmetic_catalog_json', expect.objectContaining({ method: 'POST' }))
  })

  it('is still written, marked as empty, when the read fails', async () => {
    const offline = vi.fn(async () => { throw new Error('offline') }) as unknown as typeof fetch
    for (const fetcher of [answer({ message: 'down' }, 503), answer({ not: 'a list' }), answer([]), offline]) {
      expect(JSON.parse(await buildCosmeticCatalog('https://db.test', 'key', fetcher))).toEqual({ items: null })
    }
  })

  it('asks nobody without credentials or with the CI placeholder', async () => {
    const fetcher = answer([{ id: 'frame_gold' }])
    expect(JSON.parse(await buildCosmeticCatalog(undefined, undefined, fetcher))).toEqual({ items: null })
    expect(JSON.parse(await buildCosmeticCatalog('https://ci.invalid', 'key', fetcher))).toEqual({ items: null })
    expect(fetcher).not.toHaveBeenCalled()
  })
})
