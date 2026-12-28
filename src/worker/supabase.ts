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

const IMAGE_FIELDS = 'name,class_slug,level,gender,visibility,snapshot,updated_at,profiles!builds_user_id_fkey(username)'
// The page's meta tags only need these; the snapshot and owner are for the image.
const PAGE_FIELDS = 'name,class_slug,level,visibility,updated_at'

export function fetchBuildMeta(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }, id: string): Promise<BuildMeta | null> {
  return fetchBuildRow<BuildMeta>(env, id, IMAGE_FIELDS)
}

export function fetchBuildPageMeta(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }, id: string): Promise<BuildPageMeta | null> {
  return fetchBuildRow<BuildPageMeta>(env, id, PAGE_FIELDS)
}

/** Direct PostgREST call (not the supabase-js SDK — this Worker is a
 * separate bundle from the SPA, pulling in the full SDK here just for one
 * read-only query isn't worth the size). Same anon key the client ships,
 * same RLS: a private build simply won't come back, which callers treat as
 * "no enrichment, serve the page/image unchanged". */
async function fetchBuildRow<T extends { visibility: BuildMeta['visibility'] }>(env: { SUPABASE_URL: string; SUPABASE_ANON_KEY: string }, id: string, fields: string): Promise<T | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null

  const url = `${env.SUPABASE_URL}/rest/v1/builds?id=eq.${id}&select=${fields}`
  const res = await fetch(url, {
    // Crawlers and link previews hit the same build in bursts; a minute of
    // edge cache spares Supabase the repeats (edits show up within it).
    cf: { cacheTtl: 60 },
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
  const row = ((await res.json()) as Omit<ProfileMeta, 'build_count' | 'like_count' | 'rank'>[])[0]
  if (!row) return null
  let summary: { build_count?: number; like_count?: number; ranks?: { rank_name?: string; rank_color?: string }[] } = {}
  try {
    const sres = await anonGet(env, `rpc/get_public_profile_summary?p_user_id=${encodeURIComponent(row.id)}`)
    if (sres.ok) summary = (await sres.json()) as typeof summary
  } catch { /* counts are extras: the card shows without them */ }
  return {
    ...row,
    followers_count: Number(row.followers_count) || 0,
    login_streak_best: Number(row.login_streak_best) || 0,
    build_count: Number(summary.build_count) || 0,
    like_count: Number(summary.like_count) || 0,
    rank: summary.ranks?.[0]?.rank_name ? { name: summary.ranks[0].rank_name, color: summary.ranks[0].rank_color ?? '' } : null,
  }
}

/** A short link's code (supabase/migrations/20261228030000_short_links.sql). */
export const SHORT_CODE = /^[0-9A-Za-z]{8}$/
const BUILD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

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
  return typeof id === 'string' && BUILD_ID.test(id) ? id.toLowerCase() : null
}
