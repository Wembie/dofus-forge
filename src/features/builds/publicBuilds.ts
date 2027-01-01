// What Explore, build cards and tag chips read, kept apart from the rest of
// the builds API so those pages load only this on startup. api.ts re-exports
// everything here, so other callers keep importing from api.ts.
import { getSupabase } from '@/lib/supabase.ts'
import type { BuildSnapshot, Gender } from '@/store/buildStore.ts'
import { sanitizeSnapshot } from '@/engine/snapshot.ts'
import { resolveProfileAvatar } from '@/features/profile/exclusiveAppearance.ts'
import type { BuildLanguage } from './buildLanguage.ts'

export type BuildVisibility = 'private' | 'unlisted' | 'public'
export type ExploreSort = 'rating' | 'likes' | 'recent' | 'views'

export type BuildOwner = {
  username:     string
  display_name: string | null
  avatar_url:   string | null
  exclusive_avatar_slug?: string | null
}

export type TagCategory = 'playstyle' | 'element' | 'general'
export type Tag = { id: number; name: string; category: TagCategory }

export type BuildGameVersions = {
  game_version?: string | null
  created_game_version?: string | null
}

export type BuildRow = BuildGameVersions & {
  id:            string
  name:          string
  slug:          string | null
  class_slug:    string
  gender:        Gender
  level:         number
  visibility:    BuildVisibility
  like_count:    number
  avg_rating:    number
  rating_count:  number
  view_count:    number
  comment_count: number
  is_featured?:  boolean
  created_at:    string
  /** The first time it became public; null while it never was. */
  first_published_at?: string | null
  user_id:       string
  fork_of:       string | null
  /** The language the build was written in; null for builds published before it was recorded. */
  language?:     BuildLanguage | null
  snapshot:      BuildSnapshot
  profiles:      BuildOwner | null
  build_tags?:   { tags: Tag | null }[]
}

export function buildTags(build: Pick<BuildRow, 'build_tags'>): Tag[] {
  return (build.build_tags ?? []).map(bt => bt.tags).filter((tag): tag is Tag => tag != null)
}

/** Most tags a build can carry: enough to describe it, few enough to scan. */
export const MAX_BUILD_TAGS = 5

/** When readers first could find it; its save date until then. */
export const publishedAt = (build: Pick<BuildRow, 'created_at' | 'first_published_at'>) => build.first_published_at ?? build.created_at

/** updated_at versions the build's preview image URL (the Worker uses the same value). */
export type BuildDetailRow = BuildRow & { updated_at: string }

// `profiles!builds_user_id_fkey` is required, not optional — builds has
// several relationships to profiles (fk_pinned_build, plus many-to-many via
// build_likes/build_ratings/build_bookmarks as junction tables), so a bare
// `profiles(...)` embed is ambiguous and PostgREST rejects it (PGRST201).
export const ROW_COLUMNS = 'id, name, slug, class_slug, gender, level, visibility, is_featured, like_count, avg_rating, rating_count, view_count, comment_count, created_at, first_published_at, game_version, created_game_version, language, user_id, fork_of, profiles!builds_user_id_fkey(username, display_name, avatar_url, exclusive_avatar_slug), build_tags(tags(id, name, category))'
export const DETAIL_COLUMNS = `${ROW_COLUMNS}, snapshot, updated_at`
// Cards draw the equipment icons (snapshot.e) and the build's main stats, which
// need the points, scrolls and magesmithy too (a, s, r). Names and passives are
// left out, and cardRows() rebuilds a minimal snapshot from those paths.
// dr: a card's stats count the build's Dracorunes, like its page does.
export const LIST_COLUMNS = `${ROW_COLUMNS}, e:snapshot->e, a:snapshot->a, s:snapshot->s, r:snapshot->r, dr:snapshot->dr`

// Keep reads working while the additive migrations reach the hosted database.
// Only a missing optional column permits a retry; network/RLS errors stay errors.
export type DbError = { code?: string; message: string } | null
export const missingColumn = (error: DbError) =>
  (error?.code === '42703' || error?.code === 'PGRST204') && error.message.match(/created_game_version|language|first_published_at/)?.[0]
export async function withBuildOrigin<T extends { error: DbError }>(columns: string, query: (columns: string) => PromiseLike<T>): Promise<T> {
  const result = await query(columns)
  const column = missingColumn(result.error)
  return column && columns.includes(`${column}, `) ? withBuildOrigin(columns.replace(`${column}, `, ''), query) : result
}

// Each function below reports failures as an `error` value. Supabase already
// does that for failed requests, but getSupabase() itself can still reject
// (supabase-js chunk failed to load: offline, stale deploy), and an awaited
// rejection would leave the caller's loading state hanging. guard() turns it
// into the same failure value the function returns for any other error.
export function guard<A extends unknown[], R>(fn: (...args: A) => Promise<R>, fallback: (error: string) => NoInfer<R>) {
  return async (...args: A): Promise<R> => {
    try {
      return await fn(...args)
    } catch (e) {
      return fallback(e instanceof Error ? e.message : String(e))
    }
  }
}

// A stored snapshot is user-written jsonb: normalize it before any page
// reads snap.a / snap.e (a malformed one would otherwise crash the page for
// every viewer).
export const EMPTY_SNAPSHOT = sanitizeSnapshot({ v: 1 })!
export function safeRow<T extends { snapshot: BuildSnapshot; profiles?: BuildOwner | null }>(row: T): T {
  return { ...row, snapshot: sanitizeSnapshot(row.snapshot) ?? EMPTY_SNAPSHOT, ...(row.profiles ? { profiles: resolveProfileAvatar(row.profiles) } : {}) }
}
export const safeRows = <T extends { snapshot: BuildSnapshot }>(rows: T[]): T[] => rows.map(safeRow)
export type CardRow = Omit<BuildRow, 'snapshot'> & { e?: unknown; a?: unknown; s?: unknown; r?: unknown; dr?: unknown }
export function cardRow({ e, a, s, r, dr, ...row }: CardRow): BuildRow {
  const snapshot = sanitizeSnapshot({ v: 1, c: row.class_slug, l: row.level, g: row.gender === 'female' ? 'f' : 'm', e, a, s, r, dr }) ?? EMPTY_SNAPSHOT
  return { ...row, snapshot, profiles: row.profiles ? resolveProfileAvatar(row.profiles) : row.profiles }
}
export const cardRows = (rows: unknown[]): BuildRow[] => (rows as CardRow[]).map(cardRow)

const SORT_COLUMN: Record<ExploreSort, string> = {
  // Bayesian average (generated column): one 5-star vote no longer beats dozens of 4.9s.
  rating: 'rating_score',
  likes:  'like_count',
  recent: 'first_published_at',
  views:  'view_count',
}

export const fetchPublicBuilds = guard(async function fetchPublicBuilds(opts: { classSlug?: string | null; userId?: string | null; tagId?: number | null; search?: string | null; minLevel?: number | null; maxLevel?: number | null; language?: BuildLanguage | null; following?: boolean; sort: ExploreSort; page: number; pageSize?: number }) {
  const supabase  = await getSupabase()
  const pageSize  = opts.pageSize ?? 24
  const from      = opts.page * pageSize
  const to        = from + pageSize - 1
  const { data, error, count } = await withBuildOrigin(LIST_COLUMNS, columns => {
    // A second, aliased !inner embed filters by tag without trimming the
    // build_tags list each card displays.
    const select = opts.tagId ? `${columns}, filter_tag:build_tags!inner(tag_id)` : columns
    // The total only matters for the first page ("Load more" keeps it), and
    // an exact count re-runs the whole filtered query on top of the page.
    const count = opts.page === 0 ? { count: 'exact' as const } : undefined
    // following_builds() returns builds rows (signed-in only), so the same
    // embeds, filters and order apply to the people-I-follow feed.
    let query = (opts.following
      ? supabase.rpc('following_builds', {}, { get: true, ...count }).select(select)
      : supabase.from('builds').select(select, count))
      .eq('visibility', 'public')
      .order(opts.sort === 'recent' && !columns.includes(SORT_COLUMN.recent) ? 'created_at' : SORT_COLUMN[opts.sort], { ascending: false })
    // Equal rating scores: the build more players rated comes first.
    if (opts.sort === 'rating') query = query.order('rating_count', { ascending: false })
    // Tie-breaker: most builds share like/view/rating counts (often 0), and
    // offset pages over an unstable order repeat or skip builds on "Load more".
    query = query.order('id', { ascending: true }).range(from, to)
    if (opts.tagId) query = query.eq('filter_tag.tag_id', opts.tagId)
    if (opts.classSlug) query = query.eq('class_slug', opts.classSlug)
    if (opts.userId) query = query.eq('user_id', opts.userId)
    if (opts.minLevel != null) query = query.gte('level', opts.minLevel)
    if (opts.maxLevel != null) query = query.lte('level', opts.maxLevel)
    if (opts.language) query = query.eq('language', opts.language)
    // `builds.search_vector` is a generated+indexed tsvector column (idx_builds_search,
    // a GIN index — see docs/DATABASE.md). 'simple'
    // config matches exactly how the column itself was generated (no language stemming,
    // since names/descriptions are free text in any of the app's 4 languages).
    //
    // Per-word PREFIX match (word:*) instead of plainto_tsquery's whole-word match — typing
    // "Emp" needs to find "Empujes" as the user types, which a whole-word tsquery can't do
    // (and plain `ilike '%x%'` would, but at the cost of a full sequential scan: no index
    // supports a leading wildcard without a separate pg_trgm index, which doesn't exist here).
    // This still hits the existing GIN index.
    //
    // The column splits words at punctuation ("12/6/3" is 12, 6, 3), so a typed word is
    // split the same way and its parts must follow each other (<->).
    if (opts.search?.trim()) {
      const tsQuery = opts.search
        .trim()
        .split(/\s+/)
        // Letters and digits only: also keeps tsquery operators out — avoid syntax errors, not a security issue (PostgREST params are always bound, never interpolated SQL)
        .map(w => (w.match(/[\p{L}\p{N}]+/gu) ?? []).map(part => `${part}:*`).join(' <-> '))
        .filter(Boolean)
        .join(' & ')
      if (tsQuery) query = query.textSearch('search_vector', tsQuery, { config: 'simple' })
    }
    return query
  })
  return { data: cardRows((data ?? []) as unknown[]), error: error?.message ?? null, count: opts.page === 0 ? count ?? 0 : null }
}, error => ({ data: [] as BuildRow[], error, count: null as number | null }))

let tagsPromise: Promise<Tag[]> | null = null

/** The tag catalog (seeded, moderator-managed): fetched once per session. */
export function fetchTags(): Promise<Tag[]> {
  if (!tagsPromise) {
    tagsPromise = getSupabase()
      .then(supabase => supabase.from('tags').select('id, name, category').order('id'))
      .then(({ data, error }) => {
        if (error) throw error
        return (data ?? []) as Tag[]
      })
      .catch(() => {
        tagsPromise = null
        return []
      })
  }
  return tagsPromise
}

export type CommunityStats = {
  usersCount:        number
  buildsCount:       number
  publicBuildsCount: number
  likesCount:        number
  viewsCount:        number
  buildsThisWeek:    number
  // null until the forge_runs migration has been run on the database.
  forgeRunsCount:     number | null
  forgeFinishedCount: number | null
}

/**
 * Headline numbers for the Explore stats bar — one RPC round trip
 * (get_community_stats) instead of six separate count queries.
 */
// The database caches these for 5 minutes too; the client keeps its copy as
// long so going back and forth to Explore doesn't ask again.
const STATS_TTL_MS = 5 * 60 * 1000
let statsCache: { at: number; data: CommunityStats } | null = null

export async function fetchCommunityStats(): Promise<{ data: CommunityStats | null; error: string | null }> {
  if (statsCache && Date.now() - statsCache.at < STATS_TTL_MS) return { data: statsCache.data, error: null }
  const result = await loadCommunityStats()
  if (result.data && !result.error) statsCache = { at: Date.now(), data: result.data }
  return result
}

const loadCommunityStats = guard(async function loadCommunityStats(): Promise<{ data: CommunityStats | null; error: string | null }> {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('get_community_stats')
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, number> | null
  const stats: CommunityStats = {
    usersCount:        Number(row?.users_count ?? 0),
    buildsCount:       Number(row?.builds_count ?? 0),
    publicBuildsCount: Number(row?.public_builds_count ?? 0),
    likesCount:        Number(row?.likes_count ?? 0),
    viewsCount:        Number(row?.views_count ?? 0),
    buildsThisWeek:    Number(row?.builds_this_week ?? 0),
    forgeRunsCount:     row?.forge_runs_count == null ? null : Number(row.forge_runs_count),
    forgeFinishedCount: row?.forge_finished_count == null ? null : Number(row.forge_finished_count),
  }
  return { data: stats, error: error?.message ?? null }
}, error => ({ data: null, error }))

/**
 * Total builds on the site, public + private — a single security-definer
 * RPC (get_total_builds_count), since builds' own RLS would otherwise only
 * let this count public builds + the caller's own. Returns just a number,
 * never row content, so bypassing RLS here doesn't leak anything.
 */
export const fetchTotalBuildsCount = guard(async function fetchTotalBuildsCount() {
  const supabase = await getSupabase()
  const { data, error } = await supabase.rpc('get_total_builds_count')
  return { count: typeof data === 'number' ? data : Number(data ?? 0), error: error?.message ?? null }
}, error => ({ count: 0, error }))
