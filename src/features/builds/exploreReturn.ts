const SEARCH_KEY = 'df:explore-search'
const SCROLL_KEY = 'df:explore-scroll'

/** Location state the build page sends back so Explore restores the reader's place. */
export const EXPLORE_RETURN_STATE = { exploreReturn: true } as const

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

// Re-serialized so only plain query parameters ever reach a link.
function normalize(search: string): string {
  return new URLSearchParams(search).toString()
}

export function rememberExploreSearch(search: string) {
  try { storage()?.setItem(SEARCH_KEY, normalize(search)) } catch { /* storage full or blocked */ }
}

export function exploreReturnPath(prefix: string): string {
  let stored: string | null = null
  try { stored = storage()?.getItem(SEARCH_KEY) ?? null } catch { /* blocked */ }
  const search = stored ? normalize(stored) : ''
  return `/${prefix}explore${search ? `?${search}` : ''}`
}

export function rememberExploreScroll(search: string, y: number) {
  try { storage()?.setItem(SCROLL_KEY, JSON.stringify({ search: normalize(search), y: Math.max(0, Math.round(y)) })) } catch { /* blocked */ }
}

/** The scroll offset saved for exactly this Explore search, if any. */
export function savedExploreScroll(search: string): number | null {
  try {
    const raw = storage()?.getItem(SCROLL_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { search?: unknown; y?: unknown }
    return parsed.search === normalize(search) && typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : null
  } catch {
    return null
  }
}

export const MIN_LEVEL = 1
export const MAX_LEVEL = 200

/** A level bound from the URL: a whole number 1-200, or null when absent or invalid. */
export function parseLevel(value: string | null | undefined): number | null {
  if (value == null || value.trim() === '') return null
  const n = Number(value)
  if (!Number.isInteger(n) || n < MIN_LEVEL || n > MAX_LEVEL) return null
  return n
}

/** Orders the two bounds and drops the ones that filter nothing (min 1, max 200). */
export function normalizeLevelRange(min: number | null, max: number | null): { min: number | null; max: number | null } {
  let lo = min
  let hi = max
  if (lo != null && hi != null && lo > hi) [lo, hi] = [hi, lo]
  return { min: lo != null && lo > MIN_LEVEL ? lo : null, max: hi != null && hi < MAX_LEVEL ? hi : null }
}
