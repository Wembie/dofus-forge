import { getSupabase } from '@/lib/supabase.ts'

export type InsightsRange = 7 | 30 | 90
export const INSIGHTS_RANGES: InsightsRange[] = [7, 30, 90]
export const TOTAL_KEYS = ['signups', 'active', 'builds', 'public_builds', 'forks', 'likes', 'ratings', 'comments', 'follows', 'bookmarks', 'forge_runs', 'reports'] as const
export type TotalKey = typeof TOTAL_KEYS[number]
export const DAY_KEYS = ['active', 'signups', 'builds', 'public_builds', 'likes', 'ratings', 'comments', 'forge_runs', 'reports'] as const
export type DayKey = typeof DAY_KEYS[number]
export const FUNNEL_KEYS = ['accounts', 'with_build', 'with_public', 'with_feedback'] as const
export type FunnelKey = typeof FUNNEL_KEYS[number]
export const STREAK_BANDS = ['1_6', '7_29', '30_99', '100'] as const

export type Change = { current: number; previous: number }
export type DayRow = { day: string } & Record<DayKey, number>
export type Funnel = Record<FunnelKey, number>
export type Cohort = { week: string; size: number; returned: number; seen7: number; weeks: number[] }
export type TopBuild = { id: string; name: string; classSlug: string; username: string | null; count: number; likeCount: number; viewCount: number; avgRating: number; ratingCount: number }
export type TopCreator = { username: string; displayName: string | null; likes: number; ratings: number; comments: number; builds: number }
export type Share = { key: string; all: number; range: number }
export type SiteInsights = {
  days: InsightsRange
  range: { start: string | null; end: string | null }
  totals: Record<TotalKey, Change>
  avgRating: { current: number | null; previous: number | null }
  views: { current: number; since: string | null }
  perDay: DayRow[]
  seen: { accounts: number; today: number; last7: number; last30: number; streaksActive: number; streakAvg: number; streakBest: number; streakBands: Record<typeof STREAK_BANDS[number], number> }
  funnel: { all: Funnel; range: Funnel }
  cohorts: Cohort[]
  topLiked: TopBuild[]
  topViewed: TopBuild[]
  topCreators: TopCreator[]
  composition: { classes: Share[]; levels: Share[]; gameVersions: Share[]; genders: Share[]; providers: Share[] }
  forge: { allTimeRuns: number; allTimeFinished: number; runs: number; signedIn: number; players: number; finished: number; allMet: number; transcendence: number; medianSeconds: number | null; intensities: Record<string, number> }
  moderation: { openBuilds: number; openComments: number; created: number; reviewed: number; medianReviewHours: number | null; reasons: Record<string, number>; hiddenBuilds: number }
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const rec = (value: unknown) => (isRecord(value) ? value : {})
const list = (value: unknown) => (Array.isArray(value) ? value : []).filter(isRecord)
const count = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0)
const num = (value: unknown) => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null
}
const day = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value)) ? value.slice(0, 10) : null)
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null)
const change = (value: unknown): Change => { const r = rec(value); return { current: count(r.current), previous: count(r.previous) } }
const counts = (value: unknown) => Object.fromEntries(Object.entries(rec(value)).filter(([k]) => k).map(([k, v]) => [k, count(v)]))
const funnel = (value: unknown): Funnel => { const r = rec(value); return Object.fromEntries(FUNNEL_KEYS.map(k => [k, count(r[k])])) as Funnel }
const shares = (value: unknown): Share[] => list(value).filter(s => text(s.key)).map(s => ({ key: String(s.key), all: count(s.all), range: count(s.range) }))
const builds = (value: unknown): TopBuild[] => list(value).filter(b => text(b.id) && text(b.name)).map(b => ({
  id: String(b.id), name: String(b.name), classSlug: text(b.class_slug) ?? '', username: text(b.username),
  count: count(b.count), likeCount: count(b.like_count), viewCount: count(b.view_count),
  avgRating: num(b.avg_rating) ?? 0, ratingCount: count(b.rating_count),
}))

/** Validates admin_site_insights; anything malformed is dropped or zeroed, never shown as a real figure. */
export function parseSiteInsights(data: unknown): SiteInsights {
  const raw = rec(data), totals = rec(raw.totals), seen = rec(raw.seen), bands = rec(seen.streak_bands)
  const avg = rec(totals.avg_rating), views = rec(totals.views), range = rec(raw.range)
  const comp = rec(raw.composition), forge = rec(raw.forge), mod = rec(raw.moderation), fun = rec(raw.funnel)
  const days: InsightsRange = raw.days === 7 || raw.days === 90 ? raw.days : 30
  return {
    days,
    range: { start: day(range.start), end: day(range.end) },
    totals: Object.fromEntries(TOTAL_KEYS.map(k => [k, change(totals[k])])) as Record<TotalKey, Change>,
    avgRating: { current: num(avg.current), previous: num(avg.previous) },
    views: { current: count(views.current), since: day(views.since) },
    perDay: list(raw.per_day).filter(d => day(d.day))
      .map(d => ({ day: day(d.day) as string, ...Object.fromEntries(DAY_KEYS.map(k => [k, count(d[k])])) }) as DayRow),
    seen: {
      accounts: count(seen.accounts), today: count(seen.today), last7: count(seen.last_7), last30: count(seen.last_30),
      streaksActive: count(seen.streaks_active), streakAvg: num(seen.streak_avg) ?? 0, streakBest: count(seen.streak_best),
      streakBands: Object.fromEntries(STREAK_BANDS.map(k => [k, count(bands[k])])) as Record<typeof STREAK_BANDS[number], number>,
    },
    funnel: { all: funnel(fun.all), range: funnel(fun.range) },
    cohorts: list(raw.cohorts).filter(c => day(c.week)).map(c => ({
      week: day(c.week) as string, size: count(c.size), returned: count(c.returned), seen7: count(c.seen_7),
      weeks: (Array.isArray(c.weeks) ? c.weeks : []).map(count),
    })),
    topLiked: builds(raw.top_liked),
    topViewed: builds(raw.top_viewed),
    topCreators: list(raw.top_creators).filter(c => text(c.username)).map(c => ({
      username: String(c.username), displayName: text(c.display_name),
      likes: count(c.likes), ratings: count(c.ratings), comments: count(c.comments), builds: count(c.builds),
    })),
    composition: {
      classes: shares(comp.classes), levels: shares(comp.levels), gameVersions: shares(comp.game_versions),
      genders: shares(comp.genders), providers: shares(comp.providers),
    },
    forge: {
      allTimeRuns: count(forge.all_time_runs), allTimeFinished: count(forge.all_time_finished),
      runs: count(forge.runs), signedIn: count(forge.signed_in), players: count(forge.players), finished: count(forge.finished),
      allMet: count(forge.all_met), transcendence: count(forge.transcendence), medianSeconds: num(forge.median_seconds),
      intensities: counts(forge.intensities),
    },
    moderation: {
      openBuilds: count(mod.open_builds), openComments: count(mod.open_comments), created: count(mod.new), reviewed: count(mod.reviewed),
      medianReviewHours: num(mod.median_review_hours), reasons: counts(mod.reasons), hiddenBuilds: count(mod.hidden_builds),
    },
  }
}

export async function fetchSiteInsights(days: InsightsRange): Promise<SiteInsights> {
  const { data, error } = await (await getSupabase()).rpc('admin_site_insights', { p_days: days })
  if (error) throw new Error('SITE_INSIGHTS_UNAVAILABLE')
  return parseSiteInsights(data)
}
