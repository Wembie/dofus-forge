import { create } from 'zustand'
import { fetchCosmeticEvents, fetchMyCosmetics, fetchCosmeticCatalog, fetchPublishedCatalog, type CosmeticEvent, type OwnedCosmetic } from './api.ts'
import { useCosmeticAssets } from './assets.ts'

let sequence = 0
export const COSMETICS_CHANGED = 'dofus-forge:cosmetics-changed'
export const OPEN_COSMETIC_EVENT = 'dofus-forge:open-cosmetic-event'
export function openCosmeticEvent(slug: string) {
  window.dispatchEvent(new CustomEvent(OPEN_COSMETIC_EVENT, { detail: slug }))
}
type State = {
  userId: string | null | undefined; events: CosmeticEvent[]; inventory: OwnedCosmetic[]
  loading: boolean; failed: boolean; loadedAt: number; checkedAt: number; refresh: (userId: string | null, force?: boolean) => Promise<void>
  refreshIfStale: (userId: string | null) => Promise<void>
}
// The catalog is the same for everyone and only grows with a deploy (its art
// ships in the site), so it is read once per visit from the file the deploy
// wrote. The database is asked only when that file has nothing, or when an id
// turns up that it doesn't know (registered after the last deploy).
let catalogRequest: Promise<void> | null = null
let liveRequest: Promise<void> | null = null
const unresolved = new Set<string>()
const catalog = () => useCosmeticAssets.getState().items

function loadLiveCatalog(): Promise<void> {
  return liveRequest ??= fetchCosmeticCatalog()
    .then(items => { if (items.length) useCosmeticAssets.setState({ items }) })
    .finally(() => { liveRequest = null })
}
function loadCatalog(): Promise<void> {
  if (catalog().length) return Promise.resolve()
  return catalogRequest ??= fetchPublishedCatalog()
    .then(items => {
      if (catalog().length) return
      if (!items) return loadLiveCatalog()
      useCosmeticAssets.setState({ items })
    })
    .finally(() => { catalogRequest = null })
}
/** Asks the database once for ids the loaded catalog lacks; ids it doesn't have either are not asked again. */
async function resolveMissing(ids: readonly string[]): Promise<void> {
  const missing = ids.filter(id => !unresolved.has(id) && !catalog().some(item => item.id === id))
  if (!missing.length) return
  await loadLiveCatalog()
  for (const id of missing) if (!catalog().some(item => item.id === id)) unresolved.add(id)
}
/** For a custom frame about to be drawn, signed in or not. */
export function ensureCosmeticCatalog(id?: string | null): void {
  loadCatalog().then(() => resolveMissing(id ? [id] : [])).catch(() => { /* The next frame drawn tries again. */ })
}

// Coming back to the tab asks again only after this long: players switch
// between the game and the site all the time, for the same answer.
const FRESH_MS = 5 * 60_000

/** Wall clock on purpose: performance.now() and timers can stop while the
 * device sleeps. An event that opened or closed meanwhile is never fresh. */
function isFresh({ events, checkedAt }: State): boolean {
  const elapsed = Date.now() - checkedAt
  if (elapsed < 0 || elapsed >= FRESH_MS) return false
  return !events.some(event => [event.startsAt, event.endsAt].some(at => {
    const wait = at ? Date.parse(at) - Date.parse(event.serverNow) : 0
    return wait > 0 && wait <= elapsed
  }))
}

export const useCosmeticsStore = create<State>((set, get) => ({
  userId: undefined, events: [], inventory: [], loading: false, failed: false, loadedAt: 0, checkedAt: 0,
  refresh: async (userId, force = false) => {
    const previous = get()
    if (!force && previous.loading && previous.userId === userId) return
    const request = ++sequence, changedAccount = previous.userId !== userId
    set({ userId, loading: true, failed: false, ...(changedAccount ? { events: [], inventory: [] } : {}) })
    try {
      const [events, inventory] = await Promise.all([fetchCosmeticEvents(), userId ? fetchMyCosmetics() : Promise.resolve([]), loadCatalog()])
      if (request !== sequence) return
      set({ events, inventory, loading: false, loadedAt: performance.now(), checkedAt: Date.now() })
      void resolveMissing([...inventory, ...events.flatMap(event => event.items)].map(item => item.id)).catch(() => { /* The next refresh tries again. */ })
    } catch {
      if (request === sequence) set({ loading: false, failed: true })
    }
  },
  refreshIfStale: async userId => {
    const state = get()
    if (state.userId === userId && !state.failed && isFresh(state)) return
    await state.refresh(userId)
  },
}))
