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
      if (!Array.isArray(data) || !data.length) throw new Error('empty catalog')
      items = data
    } catch (err) {
      console.warn(`[cosmetics] Could not read the catalog (${(err as Error).message}): browsers will ask the database.`)
    }
  }
  return JSON.stringify({ items })
}
