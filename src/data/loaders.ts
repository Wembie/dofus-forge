const BASE = import.meta.env.BASE_URL  // '/dofus-forge/'

const cache = new Map<string, unknown>()

/** How long a download may go without receiving anything. One that stalls (a
 * phone losing signal mid-way through 5 MB) must end as an error the page can
 * retry; one that is only slow keeps going however long it takes. */
export const DATA_TIMEOUT_MS = 30_000

export async function fetchWithTimeout(url: string, ms = DATA_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController()
  let timer = setTimeout(() => controller.abort(), ms)
  try {
    const res = await fetch(url, { signal: controller.signal })
    const reader = res.body?.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    while (reader) {
      clearTimeout(timer)
      timer = setTimeout(() => controller.abort(), ms)
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      size += value.length
    }
    const body = new Uint8Array(size)
    let at = 0
    for (const chunk of chunks) { body.set(chunk, at); at += chunk.length }
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })
  } finally {
    clearTimeout(timer)
  }
}

const dataKey = (path: string, bust?: string) => bust ? `${path}?v=${encodeURIComponent(bust)}` : path

// Downloads started ahead of their parse (see prefetchLocalized), consumed once.
const prefetched = new Map<string, Promise<Response>>()

async function fetchJson<T>(path: string, bust?: string): Promise<T> {
  const key = dataKey(path, bust)
  if (cache.has(key)) return cache.get(key) as T
  const pending = prefetched.get(key)
  prefetched.delete(key)
  const res = await (pending ?? fetchWithTimeout(`${BASE}${key}`))
  if (!res.ok) throw new Error(`Failed to load ${path}: ${res.status}`)
  const data = await res.json() as T
  cache.set(key, data)
  return data
}

/** Drops parsed catalogs no longer in use: other languages than `keep` (English
 * always stays, it is the engine's base) and older data versions. Each one is
 * a few MB of heap on a phone. */
export function pruneDataCache(keep: string, bust: string) {
  const v = `?v=${encodeURIComponent(bust)}`
  for (const key of [...cache.keys()]) {
    const m = /^data\/([a-z]{2})\//.exec(key)
    if (!key.includes('?v=')) continue
    if (!key.endsWith(v) || (m && m[1] !== 'en' && m[1] !== keep)) cache.delete(key)
  }
  for (const key of [...prefetched.keys()]) {
    const m = /^data\/([a-z]{2})\//.exec(key)
    if (!key.endsWith(v) || (m && m[1] !== keep)) prefetched.delete(key)
  }
}

export type IndexItem = {
  id:    number
  name:  string
  type:  string
  slot:  string
  level: number
}

export type AppEffect = { stat: string; min: number; max: number; effect_id?: number; formatted?: string }

export type AppCondition = {
  stat:     string   // English stat name (e.g. "Strength", "Chance")
  operator: string   // ">", "<", ">=", "<="
  value:    number
  /** The same name in the catalog's language, for the ones with no stat label. */
  label?:   string
  /** Other ways to meet this condition: any one of them is enough. */
  or?:      AppCondition[]
}

export type AppItem = {
  ankama_id:   number
  name:        string
  level:       number
  type:        string
  slot:        string
  effects:     AppEffect[]
  /** Every one must hold, each through itself or one of its `or`. */
  conditions?: AppCondition[]
  set_id:      number | null
  image_url:   string | null
  description?: string
  ability?:    string
  // Weapon combat stats (only present for weapon-slot items)
  ap_cost?:     number
  crit_chance?: number
  crit_bonus?:  number
  min_range?:   number
  max_range?:   number
  max_per_turn?: number
  legendary?:  boolean
  /** `unequippable`: no player can wear it. `temporary`: only during a quest or an event. */
  restriction?: 'unequippable' | 'temporary'
  /** The only set whose pieces may be worn together with this one. */
  only_set?:   number
  /** false: the game takes no magesmithy on this piece of gear. */
  enhanceable?: false
}

export type AppSet = {
  ankama_id: number
  name:      string
  items:     number[]
  bonuses:   Record<number, AppEffect[]>
}

export async function loadIndex(lang: string, bust: string): Promise<IndexItem[]> {
  return fetchJson<IndexItem[]>(`data/${lang}/index.json`, bust)
}

// Item icons are R2 objects. Through the Worker's /img/item/ route every
// icon is a Worker invocation (an Explore page alone draws hundreds); with
// VITE_ASSETS_URL set they load from the bucket's public domain, served
// from Cloudflare's cache without running the Worker.
const ITEM_IMG_ROUTE = '/img/item/'
const ASSETS_URL = import.meta.env.VITE_ASSETS_URL?.trim().replace(/\/?$/, '/').replace(/^\/$/, '') || undefined
const ITEM_ASSETS = ASSETS_URL && `${ASSETS_URL}items/`

export function itemImageUrl(url: string | null): string | null {
  if (!url || !ITEM_ASSETS || !url.startsWith(ITEM_IMG_ROUTE)) return url
  return ITEM_ASSETS + url.slice(ITEM_IMG_ROUTE.length)
}

/** An icon missing from the bucket (item added after the last upload-items
 * sync) retries once through the Worker route, which falls back to the
 * upstream CDN. Error events don't bubble, hence the capture listener. */
export function installItemImageFallback() {
  if (!ITEM_ASSETS) return
  document.addEventListener('error', event => {
    const img = event.target
    if (!(img instanceof HTMLImageElement) || img.dataset.itemFallback || !img.src.startsWith(ITEM_ASSETS)) return
    img.dataset.itemFallback = '1'
    img.src = ITEM_IMG_ROUTE + img.src.slice(ITEM_ASSETS.length)
  }, true)
}

const withItemImages = new WeakMap<AppItem[], AppItem[]>()

export async function loadEquipment(lang: string, bust: string): Promise<AppItem[]> {
  const raw = await fetchJson<AppItem[]>(`data/${lang}/equipment.json`, bust)
  if (!ITEM_ASSETS) return raw
  let mapped = withItemImages.get(raw)
  if (!mapped) {
    mapped = raw.map(item => ({ ...item, image_url: itemImageUrl(item.image_url) }))
    withItemImages.set(raw, mapped)
  }
  return mapped
}

/** Dofus 3.8 Dracorunes (resources, not equipment): names, flavor text and
 *  icons, keyed by item id. Optional: before 3.8, or on an older deploy that
 *  lacks the file, it is an empty map and callers fall back to their own text. */
export async function loadDracorunes(lang: string, bust: string): Promise<Map<number, AppItem>> {
  const file = await fetchJson<{ gameVersion: string; items: AppItem[] }>(`data/${lang}/dracorunes.json`, bust)
  return new Map(file.items.map(item => [item.ankama_id, { ...item, image_url: itemImageUrl(item.image_url) }]))
}

export async function loadSets(lang: string, bust: string): Promise<AppSet[]> {
  return fetchJson<AppSet[]>(`data/${lang}/sets.json`, bust)
}

/** Starts downloading a language's catalog without parsing it: the network
 * overlaps the English base, while the multi-MB JSON parses stay one at a
 * time (loadIndex/loadEquipment/loadSets pick the buffered response up). */
export function prefetchLocalized(lang: string, bust: string) {
  for (const file of ['index', 'equipment', 'sets']) {
    const key = dataKey(`data/${lang}/${file}.json`, bust)
    if (cache.has(key) || prefetched.has(key)) continue
    const pending = fetchWithTimeout(`${BASE}${key}`)
    prefetched.set(key, pending)
    // A kept failure would be replayed by the next load, one file per retry.
    const drop = () => { if (prefetched.get(key) === pending) prefetched.delete(key) }
    pending.then(res => { if (!res.ok) drop() }, drop)
  }
}

/** classSlug -> { lang -> official Ankama-localized class name }. Single
 *  file, all languages — see scripts/fetch-spells.ts (breed.shortNameId
 *  resolved against each language's text table, same mechanism as spell
 *  names). Class names genuinely differ per language (e.g. Sacrier/
 *  Sacrieur, Rogue/Roublard/Tymador/Ladino), so this can't be hand-guessed. */
export async function loadClassNames(bust: string): Promise<Record<string, Record<string, string>>> {
  return fetchJson<Record<string, Record<string, string>>>('data/class-names.json', bust)
}
