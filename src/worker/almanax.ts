import {
  ALMANAX_MAX_DAYS, ALMANAX_TIME_ZONE, addDays, clampDays, isAlmanaxLang, nextParisMidnight, normalizeAlmanax, parisDate,
  type AlmanaxLang, type AlmanaxPayload,
} from '../features/almanax/almanax.ts'

const UPSTREAM = 'https://api.dofusdu.de/dofus3/v1'
const UPSTREAM_TIMEOUT_MS = 5000
// A stale copy (upstream down) is retried after this long instead of being
// kept until midnight.
const STALE_TTL = 300
// Shortest edge lifetime, so a request a second before midnight does not
// store something that expires immediately and still gets reused.
const MIN_TTL = 30

type AlmanaxEnv = { OG_BUCKET?: R2Bucket }

const STALE_HEADER = 'X-Almanax-Stale'

const json = (body: string, cacheControl: string, status = 200, extra: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cacheControl, ...extra } })

// Browsers get a lifetime counted from now, never the one stored with the
// edge copy, so nobody keeps yesterday's offering past midnight.
const browserCache = (ttl: number, stale: boolean) => `public, max-age=${stale ? Math.min(STALE_TTL, ttl) : ttl}`

/** Edge-cache key: one entry per language per Paris day, whatever the query. */
export const almanaxCacheKey = (origin: string, lang: AlmanaxLang, today: string) =>
  new Request(`${origin}/api/almanax/__cache/${lang}/${today}`)

export const almanaxBackupKey = (lang: AlmanaxLang) => `almanax/${lang}.json`

/** Seconds until the next Paris midnight, never under MIN_TTL. */
export function secondsUntilChange(now: number): number {
  return Math.max(MIN_TTL, Math.ceil((nextParisMidnight(now) - now) / 1000))
}

async function fetchUpstream(lang: AlmanaxLang, today: string): Promise<AlmanaxPayload['days'] | null> {
  const query = new URLSearchParams({
    'range[from]': today,
    'range[to]': addDays(today, ALMANAX_MAX_DAYS - 1),
    timezone: ALMANAX_TIME_ZONE,
  })
  try {
    const response = await fetch(`${UPSTREAM}/${lang}/almanax?${query}`, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) })
    if (!response.ok) return null
    const days = normalizeAlmanax(await response.json()).filter(d => d.date >= today)
    return days[0]?.date === today ? days : null
  } catch {
    return null
  }
}

/** The last good window from R2, cut to the days that have not passed. */
async function readBackup(env: AlmanaxEnv, lang: AlmanaxLang, today: string): Promise<AlmanaxPayload['days'] | null> {
  try {
    const object = await env.OG_BUCKET?.get(almanaxBackupKey(lang))
    if (!object) return null
    const stored = await object.json<AlmanaxPayload>()
    const days = Array.isArray(stored?.days) ? stored.days.filter(d => d.date >= today) : []
    return days[0]?.date === today ? days : null
  } catch {
    return null
  }
}

function slice(body: string, payload: AlmanaxPayload, days: number): string {
  return days >= payload.days.length ? body : JSON.stringify({ ...payload, days: payload.days.slice(0, days) })
}

/**
 * GET /api/almanax?lang=fr&days=7: today's offering and the next days, from
 * DofusDude, normalized to the few fields the site draws. One upstream call
 * per language per Paris day: the 30-day window is cached at the edge until
 * the next Paris midnight and every `days` is cut from it. Each fresh window
 * is also kept in R2, served (marked stale, briefly cached) if DofusDude is
 * down; with neither, a 503 the page shows as "unavailable".
 */
export async function serveAlmanax(request: Request, env: AlmanaxEnv, ctx: ExecutionContext | undefined, now = Date.now()): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  }
  const url = new URL(request.url)
  const lang = url.searchParams.get('lang') ?? 'en'
  if (!isAlmanaxLang(lang)) return json('{"error":"lang"}', 'no-store', 400)
  const days = clampDays(url.searchParams.get('days'))
  const today = parisDate(now)
  const ttl = secondsUntilChange(now)

  const cache = caches.default
  const key = almanaxCacheKey(url.origin, lang, today)
  const cached = await cache.match(key)
  if (cached) {
    const body = await cached.text()
    const cacheControl = browserCache(ttl, cached.headers.has(STALE_HEADER))
    return json(days >= ALMANAX_MAX_DAYS ? body : slice(body, JSON.parse(body) as AlmanaxPayload, days), cacheControl)
  }

  const defer = (work: Promise<unknown>) => {
    const settled = work.catch(() => undefined)
    if (ctx) ctx.waitUntil(settled)
    return settled
  }

  const fresh = await fetchUpstream(lang, today)
  let payload: AlmanaxPayload
  if (fresh) {
    payload = { lang, from: today, nextChange: nextParisMidnight(now), days: fresh }
  } else {
    const backup = await readBackup(env, lang, today)
    if (!backup) return json('{"error":"unavailable"}', 'no-store', 503)
    payload = { lang, from: today, nextChange: nextParisMidnight(now), stale: true, days: backup }
  }
  const cacheControl = browserCache(ttl, !fresh)

  const body = JSON.stringify(payload)
  const stores = [cache.put(key, json(body, cacheControl, 200, fresh ? {} : { [STALE_HEADER]: '1' }))]
  if (fresh && env.OG_BUCKET) {
    stores.push(env.OG_BUCKET.put(almanaxBackupKey(lang), body, { httpMetadata: { contentType: 'application/json' } }).then(() => undefined))
  }
  const stored = defer(Promise.all(stores))
  if (!ctx) await stored
  return json(slice(body, payload, days), cacheControl)
}
