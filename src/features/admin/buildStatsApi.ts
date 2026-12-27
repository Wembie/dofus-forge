import { getSupabase } from '@/lib/supabase.ts'

export type BuildStatsSort = 'total' | 'private' | 'recent'
export type VisibilityCounts = { total: number; public: number; unlisted: number; private: number }
export type BuildStatsCreator = VisibilityCounts & {
  username: string
  displayName: string | null
  lastCreatedAt: string | null
  /** null when the account has no limit; undefined when the server did not say. */
  quotaLimit: number | null | undefined
}
export type BuildStats = {
  totals: VisibilityCounts & { creators: number; accounts: number; avgPerCreator: number; last7: VisibilityCounts; last30: VisibilityCounts }
  byClass: (VisibilityCounts & { classSlug: string })[]
  perDay: { day: string; count: number }[]
  sort: BuildStatsSort
  rowTotal: number
  creators: BuildStatsCreator[]
}
export const BUILD_STATS_PAGE_SIZE = 50

const count = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : 0)
const isoOrNull = (value: unknown) => (typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null)
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const visibility = (raw: unknown, totalKey = 'total'): VisibilityCounts => {
  const r = isRecord(raw) ? raw : {}
  return { total: count(r[totalKey]), public: count(r.public), unlisted: count(r.unlisted), private: count(r.private) }
}

/** Validates admin_build_stats; anything malformed is dropped or zeroed, never shown as a real figure. */
export function parseBuildStats(data: unknown): BuildStats {
  const raw = isRecord(data) ? data : {}
  const totals = isRecord(raw.totals) ? raw.totals : {}
  const avg = typeof totals.avg_per_creator === 'number' ? totals.avg_per_creator : NaN
  const sort: BuildStatsSort = raw.sort === 'private' || raw.sort === 'recent' ? raw.sort : 'total'
  return {
    totals: {
      ...visibility(totals, 'builds'),
      creators: count(totals.creators), accounts: count(totals.accounts),
      avgPerCreator: Number.isFinite(avg) && avg >= 0 ? avg : 0,
      last7: visibility(totals.last_7), last30: visibility(totals.last_30),
    },
    byClass: (Array.isArray(raw.by_class) ? raw.by_class : []).filter(isRecord)
      .filter(c => typeof c.class_slug === 'string' && c.class_slug)
      .map(c => ({ classSlug: String(c.class_slug), ...visibility(c) })),
    perDay: (Array.isArray(raw.per_day) ? raw.per_day : []).filter(isRecord).filter(d => isoOrNull(d.day))
      .map(d => ({ day: String(d.day), count: count(d.count) })),
    sort,
    rowTotal: count(raw.row_total),
    creators: (Array.isArray(raw.creators) ? raw.creators : []).filter(isRecord)
      .filter(c => typeof c.username === 'string' && c.username)
      .map(c => ({
        username: String(c.username),
        displayName: typeof c.display_name === 'string' && c.display_name.trim() ? c.display_name : null,
        ...visibility(c),
        lastCreatedAt: isoOrNull(c.last_created_at),
        quotaLimit: c.quota_unlimited === true ? null : typeof c.quota_limit === 'number' && c.quota_limit >= 0 ? c.quota_limit : undefined,
      })),
  }
}

export async function fetchBuildStats(page: number, query: string, sort: BuildStatsSort): Promise<BuildStats> {
  const { data, error } = await (await getSupabase()).rpc('admin_build_stats', { p_page: page, p_query: query || null, p_sort: sort })
  if (error) throw new Error('BUILD_STATS_UNAVAILABLE')
  return parseBuildStats(data)
}
