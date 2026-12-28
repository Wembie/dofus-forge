// Shared by the Worker (/api/almanax) and the browser: no DOM, no React.

export const ALMANAX_LANGS = ['en', 'es', 'fr', 'pt'] as const
export type AlmanaxLang = typeof ALMANAX_LANGS[number]

/** The days the site shows: today and the 29 after it. */
export const ALMANAX_MAX_DAYS = 30
export const ALMANAX_DEFAULT_DAYS = 7

/** The in-game Almanax turns over at midnight on the official servers' clock. */
export const ALMANAX_TIME_ZONE = 'Europe/Paris'

export type AlmanaxDay = {
  /** yyyy-mm-dd, Paris calendar day. */
  date: string
  item: {
    id: number
    name: string
    subtype: string
    /** Site-relative icon (/img/item/<image>-128.png), or null when the API gave none. */
    icon: string | null
  }
  quantity: number
  bonus: { type: string; name: string; description: string }
  kamas: number
}

export type AlmanaxPayload = {
  lang: AlmanaxLang
  /** Paris day the window starts on. */
  from: string
  /** Epoch ms of the next Paris midnight, when today's offering changes. */
  nextChange: number
  /** True when the live source failed and this is the last stored copy. */
  stale?: boolean
  days: AlmanaxDay[]
}

export const isAlmanaxLang = (value: unknown): value is AlmanaxLang =>
  typeof value === 'string' && (ALMANAX_LANGS as readonly string[]).includes(value)

export function clampDays(value: string | number | null | undefined): number {
  const n = typeof value === 'number' ? value : Number.parseInt(value ?? '', 10)
  if (!Number.isFinite(n)) return ALMANAX_DEFAULT_DAYS
  return Math.min(ALMANAX_MAX_DAYS, Math.max(1, Math.trunc(n)))
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
// Only DofusDude's own image path survives, re-pointed at the site's
// /img/item/ route (R2 mirror with an upstream fallback).
const DOFUSDUDE_ICON = /^https:\/\/api\.dofusdu\.de\/dofus3\/v1\/img\/item\/(\d+)-(?:64|128)\.png$/

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.trunc(value) : 0)

function iconPath(urls: unknown): string | null {
  const u = urls as { sd?: unknown; icon?: unknown } | null | undefined
  for (const candidate of [u?.sd, u?.icon]) {
    const match = typeof candidate === 'string' ? candidate.match(DOFUSDUDE_ICON) : null
    if (match) return `/img/item/${match[1]}-128.png`
  }
  return null
}

/** One DofusDude almanax entry to the site's shape; null if it is not usable. */
export function normalizeAlmanaxDay(raw: unknown): AlmanaxDay | null {
  const r = raw as {
    date?: unknown
    reward_kamas?: unknown
    bonus?: { description?: unknown; type?: { name?: unknown; id?: unknown } }
    tribute?: { quantity?: unknown; item?: { ankama_id?: unknown; name?: unknown; subtype?: unknown; image_urls?: unknown; icon?: string | null } }
  } | null
  if (!r || typeof r.date !== 'string' || !DATE.test(r.date)) return null
  const item = r.tribute?.item
  const id = item?.ankama_id
  const name = text(item?.name, 120)
  if (typeof id !== 'number' || !Number.isInteger(id) || id <= 0 || !name) return null
  return {
    date: r.date,
    item: { id, name, subtype: text(item?.subtype, 40), icon: item?.icon !== undefined ? item.icon : iconPath(item?.image_urls) },
    quantity: Math.max(1, count(r.tribute?.quantity)),
    bonus: {
      type: text(r.bonus?.type?.id, 60),
      name: text(r.bonus?.type?.name, 120),
      description: text(r.bonus?.description, 600),
    },
    kamas: count(r.reward_kamas),
  }
}

/** Every usable entry, in date order, one per day. */
export function normalizeAlmanax(raw: unknown): AlmanaxDay[] {
  if (!Array.isArray(raw)) return []
  const byDate = new Map<string, AlmanaxDay>()
  for (const entry of raw) {
    const day = normalizeAlmanaxDay(entry)
    if (day && !byDate.has(day.date)) byDate.set(day.date, day)
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
}

const SITE_ICON = /^\/img\/item\/\d+-128\.png$/

/** Days already in the site's shape (the Worker's answer), checked again
 *  since they arrive over the network; same order and limits as normalizeAlmanax. */
export function parseAlmanaxDays(raw: unknown): AlmanaxDay[] {
  if (!Array.isArray(raw)) return []
  return normalizeAlmanax(raw.map(entry => {
    const d = entry as Partial<AlmanaxDay> | null
    const icon = typeof d?.item?.icon === 'string' && SITE_ICON.test(d.item.icon) ? d.item.icon : null
    return {
      date: d?.date,
      reward_kamas: d?.kamas,
      bonus: { description: d?.bonus?.description, type: { id: d?.bonus?.type, name: d?.bonus?.name } },
      tribute: { quantity: d?.quantity, item: { ankama_id: d?.item?.id, name: d?.item?.name, subtype: d?.item?.subtype, icon } },
    }
  }))
}

// Built once: constructing an Intl formatter is the expensive part.
let parisParts: Intl.DateTimeFormat | undefined
function paris(ms: number) {
  parisParts ??= new Intl.DateTimeFormat('en-US', {
    timeZone: ALMANAX_TIME_ZONE, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  })
  const parts: Record<string, number> = {}
  for (const p of parisParts.formatToParts(ms)) if (p.type !== 'literal') parts[p.type] = Number(p.value)
  return parts as { year: number; month: number; day: number; hour: number; minute: number; second: number }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The Paris calendar day at that instant, yyyy-mm-dd. */
export function parisDate(ms: number): string {
  const p = paris(ms)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

/** yyyy-mm-dd plus n calendar days. */
export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Epoch ms of the first Paris midnight after that instant (DST aware). */
export function nextParisMidnight(ms: number): number {
  const [y, m, d] = addDays(parisDate(ms), 1).split('-').map(Number)
  const wallClock = Date.UTC(y, m - 1, d)
  // Paris is UTC+1 or UTC+2; midnight never falls inside a DST jump there
  // (they happen at 02:00/03:00), so two passes settle the offset.
  let guess = wallClock - 3600_000
  for (let i = 0; i < 2; i++) {
    const p = paris(guess)
    const offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - guess
    guess = wallClock - offset
  }
  return guess
}

/** Items × quantities over the given days, the same item summed, first-needed first. */
export function shoppingList(days: AlmanaxDay[]): { id: number; name: string; quantity: number; icon: string | null }[] {
  const byItem = new Map<number, { id: number; name: string; quantity: number; icon: string | null }>()
  for (const day of days) {
    const entry = byItem.get(day.item.id)
    if (entry) entry.quantity += day.quantity
    else byItem.set(day.item.id, { id: day.item.id, name: day.item.name, quantity: day.quantity, icon: day.item.icon })
  }
  return [...byItem.values()]
}

/** Monday of the ISO week the day belongs to. */
export function weekStart(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((weekday + 6) % 7))
}

/** Consecutive days grouped by ISO week (Monday first). */
export function groupByWeek(days: AlmanaxDay[]): { start: string; days: AlmanaxDay[] }[] {
  const weeks: { start: string; days: AlmanaxDay[] }[] = []
  for (const day of days) {
    const start = weekStart(day.date)
    const last = weeks[weeks.length - 1]
    if (last?.start === start) last.days.push(day)
    else weeks.push({ start, days: [day] })
  }
  return weeks
}
