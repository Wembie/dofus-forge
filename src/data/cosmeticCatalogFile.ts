/** The cosmetic catalog as a static file, written by every build
 * (react-router.config.ts buildEnd) and served without the Worker or the
 * database. Outside /data/ on purpose: files there are cached for a day,
 * this one revalidates on each load, so a deploy reaches everyone. */
export const COSMETIC_CATALOG_FILE = 'cosmetics-catalog.json'

/** Contents of the file. It always gets one: without a file, every visitor's
 * request would reach the Worker as a 404. `items: null` (no credentials, as
 * in CI, or a failed read) tells the browser to ask the database itself. */
export async function buildCosmeticCatalog(url: string | undefined, key: string | undefined, fetcher: typeof fetch = fetch): Promise<string> {
  let items: unknown[] | null = null
  if (url && key && !url.endsWith('.invalid')) {
    try {
      const res = await fetcher(`${url}/rest/v1/rpc/cosmetic_catalog_json`, {
        method: 'POST',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(20_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data: unknown = await res.json()
      const clean = Array.isArray(data) ? data.map(cleanCatalogItem).filter(item => item !== null) : []
      if (!clean.length) throw new Error('empty catalog')
      items = clean
    } catch (err) {
      console.warn(`[cosmetics] Could not read the catalog (${(err as Error).message}): browsers will ask the database.`)
    }
  }
  return JSON.stringify({ items })
}

const LANGS = ['es', 'en', 'fr', 'pt'] as const
const KINDS = new Set(['avatar', 'banner', 'frame'])

/** One catalog row rebuilt from checked fields only. The file is served to
 * every visitor from our own origin, so nothing the database answers goes into
 * it as is: unknown fields are dropped, ids, slugs and paths must match the
 * shapes the browser accepts, and texts are capped. Rows that fail are left out. */
export function cleanCatalogItem(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const id = typeof r.id === 'string' && /^[a-z][a-z0-9_]{0,79}$/.test(r.id) ? r.id : null
  const kind = typeof r.kind === 'string' && KINDS.has(r.kind) ? r.kind : null
  const path = typeof r.asset_path === 'string' && /^\/[a-z0-9/_-]{1,200}\.(svg|png|webp)$/.test(r.asset_path) && !r.asset_path.includes('..') ? r.asset_path : null
  if (!id || !kind || !path) return null
  const slug = typeof r.appearance_slug === 'string' && /^[a-z][a-z0-9_]{0,59}$/.test(r.appearance_slug) ? r.appearance_slug : null
  const names = r.name_i18n && typeof r.name_i18n === 'object' && !Array.isArray(r.name_i18n) ? r.name_i18n as Record<string, unknown> : {}
  const name_i18n: Record<string, string> = {}
  for (const lang of LANGS) {
    const value = names[lang]
    if (typeof value === 'string') name_i18n[lang] = value.slice(0, 2000)
  }
  const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null)
  return {
    id, kind, appearance_slug: slug, asset_path: path, name_i18n,
    unlock_source: r.unlock_source === 'streak' ? 'streak' : 'event',
    threshold: number(r.threshold), frame_outset: number(r.frame_outset),
  }
}
