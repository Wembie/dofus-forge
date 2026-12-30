export type BuildSnapshot = {
  v: 1
  c: string
  n?: string
  l: number
  g?: 'm' | 'f'
  a: number[]
  s: number
  e: (number | null)[]
  r?: Record<string, Record<string, number>>  // runes: slot -> stat -> value
}

export type BuildMeta = {
  name: string
  class_slug: string
  level: number
  gender: 'male' | 'female' | null  // builds.gender column (check constraint)
  visibility: 'private' | 'unlisted' | 'public'
  snapshot: BuildSnapshot
  profiles: { username: string } | null
  updated_at: string
}

export type BuildPageMeta = Pick<BuildMeta, 'name' | 'class_slug' | 'level' | 'visibility' | 'updated_at'>

/** Every Supabase read gives up after this long: build and profile pages wait
 * on these lookups, and a hung request must fall into the callers' fallback. */
export const SUPABASE_TIMEOUT_MS = 4000

const IMAGE_FIELDS = 'name,class_slug,level,gender,visibility,snapshot,updated_at,profiles!builds_user_id_fkey(username)'
// The page's meta tags only need these; the snapshot and owner are for the image.
const PAGE_FIELDS = 'name,class_slug,level,visibility,updated_at'

/** `fresh` skips the minute of edge cache below: a share card requested for a
 * version newer than the cached row must not be answered from the old row. */
export function fetchBuildMeta(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }, id: string, { fresh = false } = {}): Promise<BuildMeta | null> {
  return fetchBuildRow<BuildMeta>(env, id, IMAGE_FIELDS, fresh)
}

export function fetchBuildPageMeta(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }, id: string): Promise<BuildPageMeta | null> {
  return fetchBuildRow<BuildPageMeta>(env, id, PAGE_FIELDS)
}

/** Direct PostgREST call (not the supabase-js SDK — this Worker is a
 * separate bundle from the SPA, pulling in the full SDK here just for one
 * read-only query isn't worth the size). Same anon key the client ships,
 * same RLS: a private build simply won't come back, which callers treat as
 * "no enrichment, serve the page/image unchanged". */
async function fetchBuildRow<T extends { visibility: BuildMeta['visibility'] }>(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }, id: string, fields: string, fresh = false): Promise<T | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null

  const url = `${env.SUPABASE_URL}/rest/v1/builds?id=eq.${id}&select=${fields}`
  const res = await fetch(url, {
    // Crawlers and link previews hit the same build in bursts; a minute of
    // edge cache spares Supabase the repeats (edits show up within it).
    ...(fresh ? { cache: 'no-store' as const } : { cf: { cacheTtl: 60 } }),
    signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
      // A preview is requested through the build's link, which is what
      // makes an unlisted build readable (BUILD_LINK_HEADER in api.ts).
      'x-build-id': id,
    },
  })
  // An error is not an answer: callers must not read it as "no such build".
  if (!res.ok) throw new Error(`Supabase builds lookup failed (${res.status})`)
  const rows = (await res.json()) as T[]
  const row = rows[0]
  if (!row || row.visibility === 'private') return null
  return row
}

// Same rule as the app (authStore USERNAME_RE): anything else can't exist,
// so it never reaches PostgREST.
const USERNAME = /^[a-z0-9_-]{3,30}$/

/** What a profile's page title and share card show: public columns only (profiles are publicly readable). */
export type ProfileMeta = {
  id: string
  username: string
  display_name: string | null
  bio: string | null
  avatar_url: string | null
  banner_url: string | null
  exclusive_avatar_slug: string | null
  exclusive_banner_slug: string | null
  frame_mode: 'auto' | 'none' | 'custom' | null
  cosmetic_frame_id: string | null
  /** The chosen frame's picture (cosmetic_items.asset_path); null without one or when it could not be read. */
  cosmetic_frame_path: string | null
  followers_count: number
  login_streak_best: number
  /** Public builds and the likes on them (get_public_profile_summary); 0 when it could not be read. */
  build_count: number
  like_count: number
  /** The first custom rank the profile page shows (Owner, Moderator...), if any. */
  rank: { name: string; color: string } | null
}

const PROFILE_FIELDS = 'id,username,display_name,bio,avatar_url,banner_url,exclusive_avatar_slug,exclusive_banner_slug,frame_mode,cosmetic_frame_id,followers_count,login_streak_best'

type Env = { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }

const anonGet = (env: Env, path: string) => fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
  // Same minute of edge cache as builds: link previews come in bursts.
  cf: { cacheTtl: 60 },
  signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
  headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}` },
})

/**
 * The profile with this username, or null when there is none. Throws when
 * the lookup itself fails, so callers never read an outage as "no such
 * profile". The build and like counts come from the same RPC the profile
 * page uses (GET: it is a stable function, so the edge can cache it); if
 * only that call fails the card still shows, with zeros.
 */
export async function fetchProfileMeta(env: Env, username: string): Promise<ProfileMeta | null> {
  if (!USERNAME.test(username)) return null
  const res = await anonGet(env, `profiles?username=eq.${username}&select=${PROFILE_FIELDS}`)
  if (!res.ok) throw new Error(`Supabase profiles lookup failed (${res.status})`)
  const row = ((await res.json()) as Omit<ProfileMeta, 'build_count' | 'like_count' | 'rank' | 'cosmetic_frame_path'>[])[0]
  if (!row) return null
  // Extras: the card shows without them.
  const extra = async <T>(path: string): Promise<T | undefined> => {
    try {
      const xres = await anonGet(env, path)
      return xres.ok ? ((await xres.json()) as T) : undefined
    } catch {
      return undefined
    }
  }
  const [counts, frames] = await Promise.all([
    extra<{ build_count?: number; like_count?: number; ranks?: { rank_name?: string; rank_color?: string }[] }>(`rpc/get_public_profile_summary?p_user_id=${encodeURIComponent(row.id)}`),
    row.frame_mode === 'custom' && row.cosmetic_frame_id
      ? extra<{ asset_path?: string }[]>(`cosmetic_items?id=eq.${encodeURIComponent(row.cosmetic_frame_id)}&kind=eq.frame&select=asset_path`)
      : undefined,
  ])
  const summary = counts ?? {}
  return {
    ...row,
    cosmetic_frame_path: frames?.[0]?.asset_path ?? null,
    followers_count: Number(row.followers_count) || 0,
    login_streak_best: Number(row.login_streak_best) || 0,
    build_count: Number(summary.build_count) || 0,
    like_count: Number(summary.like_count) || 0,
    rank: summary.ranks?.[0]?.rank_name ? { name: summary.ranks[0].rank_name, color: summary.ranks[0].rank_color ?? '' } : null,
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The build a profile pins, as long as visitors may still open it: the
 * player's own, public or unlisted, not hidden by moderation. `undefined`
 * for an unknown (or impossible) username, `null` when nothing visible is
 * pinned. Throws when the profile lookup itself fails. The database already
 * clears a pin that breaks these rules; this re-checks on read so a stale
 * edge cache never sends anyone to a build that turned private.
 */
export async function fetchPinnedBuildId(env: Env, username: string): Promise<string | null | undefined> {
  if (!USERNAME.test(username)) return undefined
  const res = await anonGet(env, `profiles?username=eq.${username}&select=id,pinned_build_id`)
  if (!res.ok) throw new Error(`Supabase profiles lookup failed (${res.status})`)
  const row = ((await res.json()) as { id: string; pinned_build_id: string | null }[])[0]
  if (!row) return undefined
  const id = row.pinned_build_id
  if (!id || !UUID.test(id)) return null
  const bres = await fetch(`${env.SUPABASE_URL}/rest/v1/builds?id=eq.${id}&select=id,user_id,visibility,moderation_hidden`, {
    cf: { cacheTtl: 60 },
    signal: AbortSignal.timeout(SUPABASE_TIMEOUT_MS),
    // The pin is how the owner shares the build, unlisted included.
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`, 'x-build-id': id },
  })
  if (!bres.ok) return null
  const build = ((await bres.json()) as { id: string; user_id: string; visibility: BuildMeta['visibility']; moderation_hidden?: boolean }[])[0]
  const visible = build && build.id === id && build.user_id === row.id
    && (build.visibility === 'public' || build.visibility === 'unlisted') && !build.moderation_hidden
  return visible ? id : null
}

/** Whether every one of these builds is public now. Throws when the lookup itself fails. */
export async function allBuildsPublic(env: Env, ids: string[]): Promise<boolean> {
  const wanted = [...new Set(ids.map(id => id.toLowerCase()))].filter(id => UUID.test(id)).sort()
  if (wanted.length === 0) return true
  const res = await anonGet(env, `builds?id=in.(${wanted.join(',')})&visibility=eq.public&select=id`)
  if (!res.ok) throw new Error(`Supabase builds lookup failed (${res.status})`)
  const found = new Set(((await res.json()) as { id: string }[]).map(row => row.id))
  return wanted.every(id => found.has(id))
}

/** A short link's code (supabase/migrations/20261228030000_short_links.sql). */
export const SHORT_CODE = /^[0-9A-Za-z]{8}$/

/**
 * The id of the public or unlisted build behind a short code, or null when
 * the code is malformed, unknown, private or hidden by moderation (the RPC
 * answers nothing for those). Throws when the lookup itself fails. Only a
 * well-formed uuid is returned: the caller builds a redirect from it.
 */
export async function resolveShortCode(env: Env, code: string): Promise<string | null> {
  if (!SHORT_CODE.test(code)) return null
  const res = await anonGet(env, `rpc/resolve_build_short_code?p_code=${code}`)
  if (!res.ok) throw new Error(`Supabase short link lookup failed (${res.status})`)
  const id: unknown = await res.json()
  return typeof id === 'string' && UUID.test(id) ? id.toLowerCase() : null
}
