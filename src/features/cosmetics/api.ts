import { getSupabase } from '@/lib/supabase.ts'
import { parseCosmeticAsset, parseLocalizedText, localizedText, type LocalizedText } from './assets.ts'

export type CosmeticKind = 'avatar' | 'banner' | 'frame'
export type CosmeticChoices = Record<string, string | undefined>
export type CosmeticEventItem = { id: string; kind: CosmeticKind; appearanceSlug: string | null; assetPath: string; owned: boolean; selectionMode: 'choice' | 'included'; groupSlug?: string; name?: LocalizedText; outset?: number }
export type CosmeticRewardGroup = { slug: string; title: LocalizedText; mode: 'one' | 'all' }
export type CosmeticEvent = {
  slug: string; startsAt: string; endsAt: string
  serverNow: string; state: 'scheduled' | 'active' | 'ended'; claimedAt: string | null; choices: CosmeticChoices; items: CosmeticEventItem[]
  title: LocalizedText; description?: LocalizedText; groups?: CosmeticRewardGroup[]; popupMode?: 'auto' | 'manual' | 'none'
}
export type OwnedCosmetic = CosmeticEventItem & { eligible: boolean; acquiredAt: string | null }

export function formatEventDates(event: Pick<CosmeticEvent, 'startsAt' | 'endsAt'>, language: string) {
  const format = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' })
  return { start: format.format(new Date(event.startsAt)), end: format.format(new Date(event.endsAt)) }
}

function record(raw: unknown): Record<string, unknown> | null {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : null
}
function date(raw: unknown): raw is string { return typeof raw === 'string' && Number.isFinite(Date.parse(raw)) }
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
    if (!r || typeof r.slug !== 'string' || !/^[a-z][a-z0-9_]{0,59}$/.test(r.slug) || !localizedText(title, 'es') || !date(r.starts_at) || !date(r.ends_at) || !date(r.server_now) || Date.parse(r.starts_at) >= Date.parse(r.ends_at)
      || !['scheduled', 'active', 'ended'].includes(String(r.state)) || !Array.isArray(r.items)) return []
    const items = r.items.map(item).filter((i): i is CosmeticEventItem => i !== null)
    if (!items.length || items.length !== r.items.length) return []
    const groups = Array.isArray(r.groups) ? r.groups.flatMap(raw => {
      const g = record(raw)
      return g && typeof g.slug === 'string' && /^[a-z][a-z0-9_]{0,59}$/.test(g.slug) && (g.mode === 'one' || g.mode === 'all') ? [{ slug: g.slug, title: parseLocalizedText(g.title_i18n), mode: g.mode as 'one' | 'all' }] : []
    }) : undefined
    if (groups && (!groups.length || groups.some(g => !items.some(i => i.groupSlug === g.slug)) || items.some(i => !groups.some(g => g.slug === i.groupSlug)))) return []
    return [{ slug: r.slug, title, description: parseLocalizedText(r.description_i18n), groups,
      popupMode: r.popup_mode === 'manual' || r.popup_mode === 'none' ? r.popup_mode : 'auto',
      startsAt: r.starts_at, endsAt: r.ends_at, serverNow: r.server_now, state: r.state as CosmeticEvent['state'],
      claimedAt: date(r.claimed_at) ? r.claimed_at : null, choices: choices(r.choices), items }]
  })
}

export function eventTitle(event: CosmeticEvent, language: string) { return localizedText(event.title, language) }
export function eventDescription(event: CosmeticEvent, language: string) { return localizedText(event.description, language) }
export function eventGroups(event: CosmeticEvent) {
  return event.groups ?? (['avatar', 'banner', 'frame'] as const).filter(kind => event.items.some(i => i.kind === kind && i.selectionMode === 'choice')).map(kind => ({ slug: kind, title: {}, mode: 'one' as const }))
}
export async function fetchCosmeticCatalog() {
  const { data, error } = await (await getSupabase()).rpc('cosmetic_catalog_json')
  if (error) throw new Error('COSMETIC_CATALOG_UNAVAILABLE')
  return Array.isArray(data) ? data.map(parseCosmeticAsset).filter((item): item is NonNullable<typeof item> => item !== null) : []
}

export async function fetchCosmeticEvents(): Promise<CosmeticEvent[]> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('get_cosmetic_events')
  if (error) throw new Error('COSMETIC_EVENTS_UNAVAILABLE')
  return parseCosmeticEvents(data)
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
