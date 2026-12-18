import { create } from 'zustand'
import { fetchCosmeticEvents, fetchMyCosmetics, fetchCosmeticCatalog, type CosmeticEvent, type OwnedCosmetic } from './api.ts'
import { useCosmeticAssets } from './assets.ts'

let sequence = 0
export const COSMETICS_CHANGED = 'dofus-forge:cosmetics-changed'
export const OPEN_COSMETIC_EVENT = 'dofus-forge:open-cosmetic-event'
export function openCosmeticEvent(slug: string) {
  window.dispatchEvent(new CustomEvent(OPEN_COSMETIC_EVENT, { detail: slug }))
}
type State = {
  userId: string | null | undefined; events: CosmeticEvent[]; inventory: OwnedCosmetic[]
  loading: boolean; failed: boolean; loadedAt: number; refresh: (userId: string | null, force?: boolean) => Promise<void>
}
// The custom frames other players wear come from the catalog. Signed-in
// visitors get it with their events; anonymous ones load it here, once, the
// first time such a frame is drawn.
let catalogRequest: Promise<void> | null = null
export function ensureCosmeticCatalog(): void {
  if (catalogRequest || useCosmeticAssets.getState().items.length) return
  catalogRequest = fetchCosmeticCatalog()
    .then(items => { if (!useCosmeticAssets.getState().items.length) useCosmeticAssets.setState({ items }) })
    .catch(() => { catalogRequest = null })
}

export const useCosmeticsStore = create<State>((set, get) => ({
  userId: undefined, events: [], inventory: [], loading: false, failed: false, loadedAt: 0,
  refresh: async (userId, force = false) => {
    const previous = get()
    if (!force && previous.loading && previous.userId === userId) return
    const request = ++sequence, changedAccount = previous.userId !== userId
    set({ userId, loading: true, failed: false, ...(changedAccount ? { events: [], inventory: [] } : {}) })
    try {
      const [events, inventory, items] = await Promise.all([fetchCosmeticEvents(), userId ? fetchMyCosmetics() : Promise.resolve([]), fetchCosmeticCatalog()])
      if (request === sequence) { useCosmeticAssets.setState({ items }); set({ events, inventory, loading: false, loadedAt: performance.now() }) }
    } catch {
      if (request === sequence) set({ loading: false, failed: true })
    }
  },
}))
