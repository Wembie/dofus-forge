import { getSupabase } from '@/lib/supabase.ts'
import { parseCosmeticAsset, parseLocalizedText, localizedText, type CosmeticAsset, type LocalizedText } from './assets.ts'
import { COSMETIC_CATALOG_FILE } from '@/data/cosmeticCatalogFile.ts'

export type CosmeticKind = 'avatar' | 'banner' | 'frame'
export type CosmeticChoices = Record<string, string | undefined>
export type CosmeticEventItem = { id: string; kind: CosmeticKind; appearanceSlug: string | null; assetPath: string; owned: boolean; selectionMode: 'choice' | 'included'; groupSlug?: string; name?: LocalizedText; outset?: number }
export type CosmeticBundle = { slug: string; title: LocalizedText; items: string[]; available?: boolean; description?: LocalizedText }
export type CosmeticRewardGroup = { slug: string; title: LocalizedText; mode: 'one' | 'all' | 'bundle'; bundles?: CosmeticBundle[] }
export type CosmeticEvent = {
  slug: string; startsAt: string; endsAt: string | null
  serverNow: string; state: 'scheduled' | 'active' | 'ended'; claimedAt: string | null; choices: CosmeticChoices; items: CosmeticEventItem[]
  title: LocalizedText; description?: LocalizedText; groups?: CosmeticRewardGroup[]; popupMode?: 'auto' | 'manual' | 'none'; hideAfterClaim?: boolean
}
export type OwnedCosmetic = CosmeticEventItem & { eligible: boolean; acquiredAt: string | null }

// Dates are shown in the visitor's own time zone, with its name, so nobody has
// to convert from UTC (Christmas 2026 closed at 00:00 UTC, which was still the
// 24th in the Americas). `timeZone` is only passed by tests.
export function formatEventDates(event: Pick<CosmeticEvent, 'startsAt' | 'endsAt'>, language: string, timeZone?: string) {
  const format = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short', ...(timeZone ? { timeZone } : {}) })
  return { start: format.format(new Date(event.startsAt)), end: event.endsAt === null ? null : format.format(new Date(event.endsAt)) }
}

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR

/** "in 5 hours" / "dentro de 5 horas": days from two days on, then hours, then minutes. */
export function formatTimeLeft(ms: number, language: string) {
  const format = new Intl.RelativeTimeFormat(language, { numeric: 'always' })
  if (ms >= 2 * DAY) return format.format(Math.floor(ms / DAY), 'day')
  if (ms >= HOUR) return format.format(Math.floor(ms / HOUR), 'hour')
  return format.format(Math.max(1, Math.ceil(ms / MINUTE)), 'minute')
}

export type EventCountdown = { key: 'cosmetic_closes_in' | 'cosmetic_opens_in'; ms: number; urgent: boolean }

/** Time until a scheduled event opens or an active one closes, at server time `now`. */
export function eventCountdown(event: Pick<CosmeticEvent, 'state' | 'startsAt' | 'endsAt'>, now: number): EventCountdown | null {
  if (event.state === 'scheduled') {
    const ms = Date.parse(event.startsAt) - now
    return ms > 0 ? { key: 'cosmetic_opens_in', ms, urgent: false } : null
  }
  if (event.state === 'active' && event.endsAt) {
    const ms = Date.parse(event.endsAt) - now
    return ms > 0 ? { key: 'cosmetic_closes_in', ms, urgent: ms < DAY } : null
  }
  return null
}

function record(raw: unknown): Record<string, unknown> | null {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null
}
function date(raw: unknown): raw is string { return typeof raw === 'string' && Number.isFinite(Date.parse(raw)) }
function bundles(raw: unknown): CosmeticBundle[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(value => {
    const b = record(value), title = parseLocalizedText(b?.title_i18n)
    const available = b?.available !== false
    return b && (b.available === undefined || typeof b.available === 'boolean') && typeof b.slug === 'string' && /^[a-z][a-z0-9_]{0,59}$/.test(b.slug) && localizedText(title, 'es') && Array.isArray(b.items) && (available ? b.items.length > 0 : b.items.length === 0) && b.items.every((id): id is string => typeof id === 'string') && new Set(b.items).size === b.items.length
      ? [{ slug: b.slug, title, items: b.items as string[], available, description: parseLocalizedText(b.description_i18n) }] : []
  })
}
function item(raw: unknown): CosmeticEventItem | null {
  const r = record(raw), asset = parseCosmeticAsset(raw)
  if (!r || !asset) return null
  const selectionMode = r.selection_mode === 'included' ? 'included' : 'choice'
  return { id: asset.id, kind: asset.kind, appearanceSlug: asset.appearanceSlug, assetPath: asset.assetPath, name: asset.name, outset: asset.outset,
    owned: r.owned === true, selectionMode, groupSlug: typeof r.group_slug === 'string' ? r.group_slug : undefined }
}
function choices(raw: unknown): CosmeticChoices {
  const r = record(raw), result: CosmeticChoices = {}
  for (const [key, value] of Object.entries(r ?? {})) if (/^[a-z][a-z0-9_]{0,59}$/.test(key) && typeof value === 'string') result[key] = value
  return result
}

export function parseCosmeticEvents(raw: unknown): CosmeticEvent[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(value => {
    const r = record(value)
    const title = parseLocalizedText(r?.title_i18n)
    if (!r || typeof r.slug !== 'string' || !/^[a-z][a-z0-9_]{0,59}$/.test(r.slug) || !localizedText(title, 'es') || !date(r.starts_at) || (r.ends_at !== null && (!date(r.ends_at) || Date.parse(r.starts_at) >= Date.parse(r.ends_at))) || !date(r.server_now)
      || !['scheduled', 'active', 'ended'].includes(String(r.state)) || !Array.isArray(r.items)) return []
    const items = r.items.map(item).filter((i): i is CosmeticEventItem => i !== null)
    if (!items.length || items.length !== r.items.length) return []
    const groups = Array.isArray(r.groups) ? r.groups.flatMap(raw => {
      const g = record(raw)
      const options = bundles(g?.bundles)
      if (g?.mode === 'bundle' && (!Array.isArray(g.bundles) || !options.length || options.length !== g.bundles.length || new Set(options.map(b => b.slug)).size !== options.length)) return []
      return g && typeof g.slug === 'string' && /^[a-z][a-z0-9_]{0,59}$/.test(g.slug) && (g.mode === 'one' || g.mode === 'all' || g.mode === 'bundle') ? [{ slug: g.slug, title: parseLocalizedText(g.title_i18n), mode: g.mode as CosmeticRewardGroup['mode'], bundles: options }] : []
    }) : undefined
    if (groups && (!groups.length || groups.length !== (r.groups as unknown[]).length || new Set(groups.map(g => g.slug)).size !== groups.length || groups.some(g => !items.some(i => i.groupSlug === g.slug)) || items.some(i => !groups.some(g => g.slug === i.groupSlug)))) return []
    if (groups?.some(g => g.mode === 'bundle' && !g.bundles?.some(b => b.available !== false))) return []
    if (groups?.some(g => g.mode === 'bundle' && (g.bundles?.some(b => b.items.some(id => !items.some(i => i.id === id && i.groupSlug === g.slug))) || items.some(i => i.groupSlug === g.slug && !g.bundles?.some(b => b.items.includes(i.id)))))) return []
    return [{ slug: r.slug, title, description: parseLocalizedText(r.description_i18n), groups,
      popupMode: r.popup_mode === 'manual' || r.popup_mode === 'none' ? r.popup_mode : 'auto', hideAfterClaim: r.hide_after_claim === true,
      startsAt: r.starts_at, endsAt: r.ends_at, serverNow: r.server_now, state: r.state as CosmeticEvent['state'],
      claimedAt: date(r.claimed_at) ? r.claimed_at : null, choices: choices(r.choices), items }]
  })
}

export function eventTitle(event: CosmeticEvent, language: string) { return localizedText(event.title, language) }
export function eventDescription(event: CosmeticEvent, language: string) { return localizedText(event.description, language) }
export function eventGroups(event: CosmeticEvent) {
  return event.groups ?? (['avatar', 'banner', 'frame'] as const).filter(kind => event.items.some(i => i.kind === kind && i.selectionMode === 'choice')).map(kind => ({ slug: kind, title: {}, mode: 'one' as const }))
}
export function eventAwardedItems(event: CosmeticEvent, choices: CosmeticChoices = event.choices) {
  const ids = new Set(Object.values(choices))
  for (const group of event.groups ?? []) {
    if (group.mode === 'bundle') for (const id of group.bundles?.find(b => b.slug === choices[group.slug])?.items ?? []) ids.add(id)
  }
  return event.items.filter(item => item.selectionMode === 'included' || ids.has(item.id))
}
const parseCatalog = (raw: unknown): CosmeticAsset[] => Array.isArray(raw) ? raw.map(parseCosmeticAsset).filter((item): item is CosmeticAsset => item !== null) : []

/** The catalog as of the last deploy, from the static file every build writes
 * (no database, no Worker, no Supabase client). Null when it has none. */
export async function fetchPublishedCatalog(fetcher: typeof fetch = fetch): Promise<CosmeticAsset[] | null> {
  try {
    const response = await fetcher(`${import.meta.env.BASE_URL}${COSMETIC_CATALOG_FILE}`)
    if (!response.ok) return null
    const items = parseCatalog(record(await response.json())?.items)
    return items.length ? items : null
  } catch {
    return null
  }
}
/** The catalog as it is in the database right now. */
export async function fetchCosmeticCatalog() {
  const { data, error } = await (await getSupabase()).rpc('cosmetic_catalog_json')
  if (error) throw new Error('COSMETIC_CATALOG_UNAVAILABLE')
  return parseCatalog(data)
}

export async function fetchCosmeticEvents(): Promise<CosmeticEvent[]> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('get_cosmetic_events')
  if (error) throw new Error('COSMETIC_EVENTS_UNAVAILABLE')
  return parseCosmeticEvents(data)
}
/** Events for anonymous visitors through one plain REST call, so the ~230 kB
 * Supabase client still isn't downloaded by people who never sign in. */
export async function fetchPublicCosmeticEvents(fetcher: typeof fetch = fetch): Promise<CosmeticEvent[]> {
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('COSMETIC_EVENTS_UNAVAILABLE')
  const response = await fetcher(`${url}/rest/v1/rpc/get_cosmetic_events`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!response.ok) throw new Error('COSMETIC_EVENTS_UNAVAILABLE')
  return parseCosmeticEvents(await response.json())
}
export async function fetchMyCosmetics(): Promise<OwnedCosmetic[]> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('get_my_cosmetics')
  if (error) throw new Error('COSMETIC_INVENTORY_UNAVAILABLE')
  if (!Array.isArray(data)) return []
  return data.flatMap(raw => {
    const parsed = item(raw), r = record(raw)
    return parsed && r ? [{ ...parsed, eligible: r.eligible === true, acquiredAt: date(r.acquired_at) ? r.acquired_at : null }] : []
  })
}
export async function claimCosmeticEvent(slug: string, selection: CosmeticChoices): Promise<{ error: string | null; alreadyClaimed?: boolean; choices?: CosmeticChoices }> {
  try {
    const supabase = await getSupabase()
    const { data, error } = await supabase.rpc('claim_cosmetic_event', { p_event_slug: slug, p_choices: selection })
    if (error) return { error: error.message.includes('COSMETIC_EVENT_UNAVAILABLE') ? 'unavailable' : 'failed' }
    const r = record(data)
    return r?.event_slug === slug && date(r.claimed_at) ? { error: null, alreadyClaimed: r.already_claimed === true, choices: choices(r.choices) } : { error: 'failed' }
  } catch { return { error: 'failed' } }
}
