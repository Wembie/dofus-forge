import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CosmeticAsset } from './assets.ts'

const mocks = vi.hoisted(() => ({ events: vi.fn(), inventory: vi.fn(), live: vi.fn(), published: vi.fn() }))
vi.mock('./api.ts', async original => ({
  ...await original<typeof import('./api.ts')>(),
  fetchCosmeticEvents: mocks.events, fetchMyCosmetics: mocks.inventory, fetchCosmeticCatalog: mocks.live,
}))
vi.stubGlobal('fetch', mocks.published)

const raw = (id: string) => ({ id, kind: 'frame', asset_path: `/frames/v1/${id.replace(/_/g, '-')}.svg`, name_i18n: { en: id } })
const asset = (id: string) => ({ id, kind: 'frame', name: { en: id } }) as CosmeticAsset
const file = (items: unknown) => async () => new Response(JSON.stringify({ items }))

// Module state (what was already asked) starts over with each visit.
async function visit() {
  vi.resetModules()
  const store = await import('./store.ts'), { useCosmeticAssets } = await import('./assets.ts')
  return { ...store, ids: () => useCosmeticAssets.getState().items.map(i => i.id), setItems: (items: CosmeticAsset[]) => useCosmeticAssets.setState({ items }) }
}
const settle = () => new Promise(resolve => setTimeout(resolve, 0))

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset()
  mocks.events.mockResolvedValue([])
  mocks.inventory.mockResolvedValue([])
  mocks.live.mockResolvedValue([asset('frame_gold'), asset('frame_new')])
  mocks.published.mockImplementation(file([raw('frame_gold')]))
})

describe('cosmetic catalog loading', () => {
  it('reads the published file once per visit and never the database', async () => {
    const { useCosmeticsStore, ids } = await visit()
    await useCosmeticsStore.getState().refresh('me')
    await useCosmeticsStore.getState().refresh('me')
    await useCosmeticsStore.getState().refresh('other')
    expect(ids()).toEqual(['frame_gold'])
    expect(mocks.published).toHaveBeenCalledTimes(1)
    expect(mocks.published).toHaveBeenCalledWith('/cosmetics-catalog.json')
    expect(mocks.live).not.toHaveBeenCalled()
  })

  it.each([
    ['is marked as empty', file(null)],
    ['is missing', async () => new Response('Not found', { status: 404 })],
    ['is a page instead of JSON', async () => new Response('<!DOCTYPE html>')],
    ['cannot be reached', async () => { throw new Error('offline') }],
  ])('asks the database when the file %s', async (_, response) => {
    mocks.published.mockImplementation(response)
    const { useCosmeticsStore, ids } = await visit()
    await useCosmeticsStore.getState().refresh('me')
    expect(ids()).toEqual(['frame_gold', 'frame_new'])
    expect(mocks.live).toHaveBeenCalledTimes(1)
  })

  it('looks up a cosmetic registered after the deploy, once', async () => {
    mocks.inventory.mockResolvedValue([{ id: 'frame_new' }, { id: 'frame_unknown' }])
    const { useCosmeticsStore, ids } = await visit()
    await useCosmeticsStore.getState().refresh('me')
    await settle()
    expect(ids()).toContain('frame_new')
    await useCosmeticsStore.getState().refresh('me')
    await settle()
    expect(mocks.live).toHaveBeenCalledTimes(1)
  })

  it('keeps events and inventory when that lookup fails, and tries again later', async () => {
    mocks.inventory.mockResolvedValue([{ id: 'frame_new' }])
    mocks.live.mockRejectedValueOnce(new Error('offline'))
    const { useCosmeticsStore, ids } = await visit()
    await useCosmeticsStore.getState().refresh('me')
    await settle()
    expect(useCosmeticsStore.getState()).toMatchObject({ failed: false, inventory: [{ id: 'frame_new' }] })
    await useCosmeticsStore.getState().refresh('me')
    await settle()
    expect(ids()).toContain('frame_new')
  })

  it('does not replace the fresher list the admin page loaded', async () => {
    const { useCosmeticsStore, ids, setItems } = await visit()
    setItems([asset('frame_edited')])
    await useCosmeticsStore.getState().refresh('me')
    expect(ids()).toEqual(['frame_edited'])
    expect(mocks.published).not.toHaveBeenCalled()
  })

  it('draws a new frame for signed-out visitors too', async () => {
    const { ensureCosmeticCatalog, ids } = await visit()
    ensureCosmeticCatalog('frame_gold'); ensureCosmeticCatalog('frame_gold')
    await vi.waitFor(() => expect(ids()).toEqual(['frame_gold']))
    expect(mocks.published).toHaveBeenCalledTimes(1)
    expect(mocks.live).not.toHaveBeenCalled()
    ensureCosmeticCatalog('frame_new')
    await vi.waitFor(() => expect(ids()).toContain('frame_new'))
    expect(mocks.live).toHaveBeenCalledTimes(1)
  })
})
