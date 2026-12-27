import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildCosmeticCatalog, cleanCatalogItem } from './cosmeticCatalogFile.ts'

const answer = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}) })
afterEach(() => { vi.restoreAllMocks() })

describe('cosmetic catalog file', () => {
  it('holds what the database answered, read once', async () => {
    const items = [{ id: 'frame_gold', kind: 'frame', appearance_slug: null, asset_path: '/frames/v1/gold.svg', name_i18n: { en: 'Gold' }, unlock_source: 'streak', threshold: 30, frame_outset: 10 }]
    const fetcher = answer(items)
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
    const fetcher = answer([{ id: 'frame_gold', kind: 'frame', asset_path: '/frames/v1/gold.svg' }])
    expect(JSON.parse(await buildCosmeticCatalog(undefined, undefined, fetcher))).toEqual({ items: null })
    expect(JSON.parse(await buildCosmeticCatalog('https://ci.invalid', 'key', fetcher))).toEqual({ items: null })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('keeps only checked fields and drops rows with a bad id, kind or path', async () => {
    const good = { id: 'avatar_julith', kind: 'avatar', appearance_slug: 'julith', asset_path: '/avatars/exclusive/v1/julith.webp',
      name_i18n: { es: 'Julith', de: 'nein', en: 7 }, unlock_source: 'admin', threshold: 'x', frame_outset: 4, script: '<script>' }
    const rows = [good, { ...good, id: 'Bad Id' }, { ...good, kind: 'hat' }, { ...good, asset_path: 'https://evil.test/a.png' },
      { ...good, asset_path: '/avatars/../../secret.png' }, null, 'text', [good]]
    expect(JSON.parse(await buildCosmeticCatalog('https://db.test', 'key', answer(rows)))).toEqual({ items: [{
      id: 'avatar_julith', kind: 'avatar', appearance_slug: 'julith', asset_path: '/avatars/exclusive/v1/julith.webp',
      name_i18n: { es: 'Julith' }, unlock_source: 'event', threshold: null, frame_outset: 4,
    }] })
    expect(cleanCatalogItem({ ...good, name_i18n: { en: 'x'.repeat(3000) } })?.name_i18n).toEqual({ en: 'x'.repeat(2000) })
  })

  it('is marked as empty when no row passes the checks', async () => {
    expect(JSON.parse(await buildCosmeticCatalog('https://db.test', 'key', answer([{ id: 'x' }])))).toEqual({ items: null })
  })
})
