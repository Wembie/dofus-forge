/**
 * Points for the weekly creators board. The database computes the real score
 * (community_week_payload in supabase/schema.sql); these values only explain
 * it on the page, so both must change together.
 */
export const CREATOR_POINTS = {
  view: 1,
  comment: 2,
  like: 3,
  remix: 5,
  /** Any rating, whatever its stars. */
  rating: 1,
  activeDay: 1,
  activeDaysMax: 7,
} as const

/** Monday 00:00 UTC to the next Monday, as epoch milliseconds. */
export function weekBounds(now: number) {
  const day = new Date(now)
  const sinceMonday = (day.getUTCDay() + 6) % 7
  const start = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() - sinceMonday)
  return { start, end: start + 7 * 86_400_000 }
}
