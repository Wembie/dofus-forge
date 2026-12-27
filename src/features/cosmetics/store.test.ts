import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useCosmeticsStore } from './store.ts'
const mocks = vi.hoisted(() => ({ events: vi.fn(), inventory: vi.fn() }))
vi.mock('./api.ts', () => ({ fetchCosmeticEvents: mocks.events, fetchMyCosmetics: mocks.inventory, fetchCosmeticCatalog: async () => [], fetchPublishedCatalog: async () => null }))
beforeEach(() => { mocks.events.mockReset(); mocks.inventory.mockReset(); useCosmeticsStore.setState({ userId: undefined, events: [], inventory: [], loading: false, failed: false }) })
describe('account-scoped cosmetic loading', () => {
  it('discards an old account response after switching accounts', async () => {
    let finish!: (events: unknown[]) => void
    mocks.events.mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockResolvedValueOnce([{ slug: 'new-account' }])
    mocks.inventory.mockResolvedValue([])
    const oldRequest = useCosmeticsStore.getState().refresh('old')
    await useCosmeticsStore.getState().refresh('new')
    finish([{ slug: 'old-account' }]); await oldRequest
    expect(useCosmeticsStore.getState()).toMatchObject({ userId: 'new', events: [{ slug: 'new-account' }] })
  })
  it('deduplicates in-flight reads and forces a fresh read after claims', async () => {
    let finish!: (events: unknown[]) => void
    mocks.events.mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockResolvedValueOnce([])
    mocks.inventory.mockResolvedValue([])
    const initial = useCosmeticsStore.getState().refresh('same')
    await useCosmeticsStore.getState().refresh('same')
    expect(mocks.events).toHaveBeenCalledTimes(1)
    await useCosmeticsStore.getState().refresh('same', true)
    finish([{ slug: 'stale' }]); await initial
    expect(useCosmeticsStore.getState().events).toEqual([])
  })
})
