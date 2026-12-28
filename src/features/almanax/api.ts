import {
  ALMANAX_MAX_DAYS, ALMANAX_TIME_ZONE, addDays, nextParisMidnight, normalizeAlmanax, parseAlmanaxDays, parisDate,
  type AlmanaxLang, type AlmanaxPayload,
} from './almanax.ts'

const isJson = (response: Response) => response.ok && (response.headers.get('Content-Type') ?? '').includes('json')

function parsePayload(raw: unknown, lang: AlmanaxLang, now: number): AlmanaxPayload | null {
  const r = raw as { days?: unknown; stale?: unknown } | null
  const today = parisDate(now)
  const days = parseAlmanaxDays(r?.days).filter(d => d.date >= today)
  if (days[0]?.date !== today) return null
  return { lang, from: today, nextChange: nextParisMidnight(now), ...(r?.stale === true ? { stale: true } : {}), days }
}

/**
 * Today's Almanax and the 29 days after it. The Worker answers /api/almanax
 * from the edge cache; where it is not running (local dev) or fails, the
 * same read goes to DofusDude directly (CORS open, allowed by the CSP).
 * One request per language per page view: the panel and the page share it.
 */
async function load(lang: AlmanaxLang, fetcher: typeof fetch, now: number): Promise<AlmanaxPayload> {
  try {
    const edge = await fetcher(`${import.meta.env.BASE_URL}api/almanax?lang=${lang}&days=${ALMANAX_MAX_DAYS}`)
    if (isJson(edge)) {
      const payload = parsePayload(await edge.json(), lang, now)
      if (payload) return payload
    }
  } catch { /* fall through to DofusDude */ }
  const today = parisDate(now)
  const query = new URLSearchParams({ 'range[from]': today, 'range[to]': addDays(today, ALMANAX_MAX_DAYS - 1), timezone: ALMANAX_TIME_ZONE })
  const response = await fetcher(`https://api.dofusdu.de/dofus3/v1/${lang}/almanax?${query}`)
  if (!response.ok) throw new Error('ALMANAX_UNAVAILABLE')
  const days = normalizeAlmanax(await response.json()).filter(d => d.date >= today)
  if (days[0]?.date !== today) throw new Error('ALMANAX_UNAVAILABLE')
  return { lang, from: days[0].date, nextChange: nextParisMidnight(now), days }
}

const requests = new Map<string, Promise<AlmanaxPayload>>()

/** Memoized per language and Paris day; a failed read is forgotten so the next one retries. */
export function fetchAlmanax(lang: AlmanaxLang, fetcher: typeof fetch = fetch, now = Date.now()): Promise<AlmanaxPayload> {
  const key = `${lang}:${parisDate(now)}`
  let request = requests.get(key)
  if (!request) {
    request = load(lang, fetcher, now)
    requests.set(key, request)
    request.catch(() => requests.delete(key))
  }
  return request
}

export function resetAlmanaxCache() {
  requests.clear()
}
