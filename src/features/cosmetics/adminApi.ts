import { getSupabase } from '@/lib/supabase.ts'
import { parseCosmeticAsset, type CosmeticAsset, type LocalizedText } from './assets.ts'
export type EventStatus = 'draft' | 'published' | 'paused' | 'archived'
export type EventGroupDraft = { slug: string; title: LocalizedText; mode: 'one' | 'all' | 'bundle'; items: string[]; bundles?: { slug: string; title: LocalizedText; items: string[]; available?: boolean; description?: LocalizedText }[] }
export type EventDraft = {
  slug: string; revision: number; title: LocalizedText; description: LocalizedText; starts_at: string; ends_at: string | null; hide_after_claim?: boolean
  status: EventStatus; popup_mode: 'auto' | 'manual' | 'none'; audience: 'everyone' | 'selected'; recipients: string[]; groups: EventGroupDraft[]; recipientNames?: Record<string, string>
}
export type AdminEvent = EventDraft & { claimCount: number; updatedAt: string }
export type AdminCosmeticHistory = { id: string; action: string; event_slug: string | null; target_username: string | null; actor_username: string | null; cosmetic_id: string | null; note: string; created_at: string }
export type CosmeticUserOption = { id: string; username: string }
export type CosmeticWorkspace = { items: CosmeticAsset[]; events: AdminEvent[]; history: AdminCosmeticHistory[] }
export function emptyEvent(): EventDraft {
  const start = new Date(); start.setUTCDate(start.getUTCDate() + 1); start.setUTCHours(0, 0, 0, 0)
  return { slug: '', revision: 0, title: { es: '' }, description: { es: '' }, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + 86400000).toISOString(), status: 'draft', popup_mode: 'auto', audience: 'everyone', recipients: [], groups: [] }
}
export async function fetchCosmeticWorkspace(): Promise<CosmeticWorkspace> {
  const { data, error } = await (await getSupabase()).rpc('admin_cosmetic_workspace')
  if (error || !data || typeof data !== 'object') throw new Error('COSMETIC_ADMIN_UNAVAILABLE')
  const raw = data as { items?: unknown[]; events?: Record<string, unknown>[]; history?: AdminCosmeticHistory[] }
  return { items: (raw.items ?? []).map(parseCosmeticAsset).filter((i): i is CosmeticAsset => i !== null), history: raw.history ?? [],
    events: (raw.events ?? []).map(e => ({ slug: String(e.slug), revision: Number(e.revision), title: e.title_i18n as LocalizedText, description: e.description_i18n as LocalizedText,
      starts_at: new Date(String(e.starts_at)).toISOString(), ends_at: e.ends_at === null ? null : new Date(String(e.ends_at)).toISOString(), hide_after_claim: e.hide_after_claim === true, status: e.status as EventStatus, popup_mode: e.popup_mode as EventDraft['popup_mode'], audience: e.audience as EventDraft['audience'],
      recipients: e.recipients as string[], recipientNames: Object.fromEntries(((e.recipient_users ?? []) as CosmeticUserOption[]).map(u => [u.id, u.username])), claimCount: Number(e.claim_count), updatedAt: String(e.updated_at),
      groups: (e.groups as Record<string, unknown>[]).map(g => ({ slug: String(g.slug), title: g.title_i18n as LocalizedText, mode: g.mode as EventGroupDraft['mode'], items: g.items as string[], bundles: Array.isArray(g.bundles) ? g.bundles.map(b => ({ slug: String(b.slug), title: b.title_i18n as LocalizedText, items: b.items as string[], available: b.available !== false, description: b.description_i18n as LocalizedText })) : [] })) })) }
}
export async function saveCosmeticEvent(draft: EventDraft) {
  const { error } = await (await getSupabase()).rpc('admin_save_cosmetic_event', { p_document: draft })
  if (error) throw new Error(error.message)
}
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function rebase(base: unknown, mine: unknown, live: unknown): unknown {
  if (same(base, mine)) return live
  if (!isRecord(base) || !isRecord(mine) || !isRecord(live)) return mine
  return Object.fromEntries([...new Set([...Object.keys(live), ...Object.keys(mine)])].map(key => [key, rebase(base[key], mine[key], live[key])]))
}
/** Reapplies the edits made on `base` over the live event. Claimed events keep their live rewards: the server refuses to change them. */
export function rebaseEventDraft(base: EventDraft, mine: EventDraft, live: AdminEvent) {
  const rewardsReverted = !(base as Partial<AdminEvent>).claimCount && live.claimCount > 0 && !same(base.groups, mine.groups)
  const draft = rebase(base, mine, live) as EventDraft
  return { draft: rewardsReverted ? { ...draft, groups: live.groups } : draft, rewardsReverted }
}
export async function grantCosmetic(userId: string, itemId: string, note: string) {
  const { data, error } = await (await getSupabase()).rpc('admin_grant_cosmetic', { p_user_id: userId, p_cosmetic_id: itemId, p_note: note })
  if (error) throw new Error(error.message)
  return (data as { already_owned?: boolean } | null)?.already_owned === true
}
export async function registerCosmetic(item: { id: string; kind: CosmeticAsset['kind']; appearance_slug: string | null; asset_path: string; name: LocalizedText; frame_outset: number }) {
  const { error } = await (await getSupabase()).rpc('admin_register_cosmetic', { p_item: item })
  if (error) throw new Error(error.message)
}
export async function searchCosmeticUsers(query: string): Promise<CosmeticUserOption[]> {
  const normalized = query.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30)
  if (normalized.length < 2) return []
  const escaped = normalized.replace(/\\/g, '\\\\').replace(/_/g, '\\_')
  const { data, error } = await (await getSupabase()).from('profiles').select('id,username').ilike('username', `${escaped}%`).order('username').limit(12)
  if (error) throw new Error('COSMETIC_USERS_UNAVAILABLE')
  return data ?? []
}

export type EventReportList = 'claimed' | 'pending'
export type EventReportRow = { username: string; at: string | null; choices: Record<string, string> }
export type EventReport = {
  eligible: number; claimed: number; pending: number; firstClaim: string | null; lastClaim: string | null
  choices: { group: string; option: string; count: number }[]
  days: { day: string; count: number }[]
  list: EventReportList; rowTotal: number; rows: EventReportRow[]
}
export const EVENT_REPORT_PAGE_SIZE = 50

const count = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0)
const isoOrNull = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null)
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)

/** Validates admin_cosmetic_event_report; anything malformed is dropped, never shown as a real figure. */
export function parseEventReport(data: unknown): EventReport {
  const raw = isRecord(data) ? data : {}
  const list: EventReportList = raw.list === 'pending' ? 'pending' : 'claimed'
  const rows = (Array.isArray(raw.rows) ? raw.rows : []).filter(isRecord).filter(r => typeof r.username === 'string' && r.username)
  const claimed = count(raw.claimed), pending = count(raw.pending)
  return {
    // The server counts today's audience, which can leave out players who claimed before it was narrowed.
    eligible: Math.max(count(raw.eligible), claimed + pending), claimed, pending,
    firstClaim: isoOrNull(raw.first_claim), lastClaim: isoOrNull(raw.last_claim),
    choices: (Array.isArray(raw.choices) ? raw.choices : []).filter(isRecord)
      .filter(c => typeof c.group === 'string' && typeof c.option === 'string')
      .map(c => ({ group: String(c.group), option: String(c.option), count: count(c.count) })),
    days: (Array.isArray(raw.days) ? raw.days : []).filter(isRecord).filter(d => isoOrNull(d.day))
      .map(d => ({ day: String(d.day), count: count(d.count) })),
    list, rowTotal: count(raw.row_total),
    rows: rows.map(r => ({
      username: String(r.username),
      at: isoOrNull(list === 'pending' ? r.joined : r.claimed_at),
      choices: isRecord(r.choices) ? Object.fromEntries(Object.entries(r.choices).filter(([, v]) => typeof v === 'string')) as Record<string, string> : {},
    })),
  }
}

export async function fetchEventReport(slug: string, list: EventReportList, page: number, query: string): Promise<EventReport> {
  const { data, error } = await (await getSupabase()).rpc('admin_cosmetic_event_report', { p_slug: slug, p_list: list, p_page: page, p_query: query || null })
  if (error) throw new Error('COSMETIC_REPORT_UNAVAILABLE')
  return parseEventReport(data)
}
