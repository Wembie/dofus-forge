import type { CosmeticEvent } from './api.ts'

const CACHE_KEY = 'dofus-forge:event-teaser'
const DISMISSED_KEY = 'dofus-forge:event-teaser-dismissed'
const CACHE_MS = 15 * 60_000

type Cached = { at: number; events: CosmeticEvent[] }

export function readCache(now: number): Cached | null {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? 'null') as Cached | null
    return cached && now - cached.at < CACHE_MS && Array.isArray(cached.events) ? cached : null
  } catch { return null }
}
export function writeCache(events: CosmeticEvent[], now: number) {
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: now, events } satisfies Cached)) } catch { /* storage blocked */ }
}
export function dismissedTeasers(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(DISMISSED_KEY) ?? '[]') as unknown
    return Array.isArray(list) ? list.filter((slug): slug is string => typeof slug === 'string') : []
  } catch { return [] }
}
export function dismissTeaser(slug: string) {
  try { localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissedTeasers().filter(s => s !== slug), slug].slice(-20))) } catch { /* storage blocked */ }
}

/** The event worth announcing: active, claimable, not dismissed by this visitor
 * and, for a list fetched `elapsedMs` ago, not closed since. */
export function teaserEvent(events: CosmeticEvent[], dismissed: string[], elapsedMs = 0): CosmeticEvent | null {
  const open = (e: CosmeticEvent) => !e.endsAt || Date.parse(e.endsAt) > Date.parse(e.serverNow) + elapsedMs
  return events.find(e => e.state === 'active' && e.popupMode !== 'none' && !dismissed.includes(e.slug) && open(e)) ?? null
}
