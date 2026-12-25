import type { FrameMode } from '@/features/cosmetics/frames.ts'
import { parsePublicCustomRanks } from '@/features/ranks/api.ts'
import type { PublicCustomRank } from '@/features/ranks/catalog.tsx'

export type CommunityMember = {
  username: string
  avatarUrl: string | null
  exclusiveAvatarSlug: string | null
  frameMode: FrameMode
  frameCosmeticId: string | null
  bestStreak: number
  /** Current streak, 0 once it broke. */
  streak: number
  publicBuilds: number
}

export type CreatorEntry = CommunityMember & {
  score: number
  views: number
  likes: number
  ratings: number
  ratingPoints: number
  comments: number
  remixes: number
  activeDays: number
}

/** ranks: the player's public custom ranks, in display order (usually one). */
export type DirectoryPlayer = CommunityMember & { likes: number; joined: string | null; ranks: PublicCustomRank[] }
export type PlayerSort = 'builds' | 'streak' | 'newest' | 'name'
export const PLAYER_SORTS: PlayerSort[] = ['builds', 'streak', 'newest', 'name']
export const DIRECTORY_PAGE_SIZE = 24
export type PlayerPage = { total: number; players: DirectoryPlayer[] }

export type CommunityWeek = { weekStart: string; creators: CreatorEntry[]; streaks: CommunityMember[] }

type Row = Record<string, unknown>
const USERNAME = /^[a-z0-9_-]{3,30}$/
const int = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0)
const text = (value: unknown) => (typeof value === 'string' && value ? value : null)
const rows = (value: unknown): Row[] => (Array.isArray(value) ? value.filter((r): r is Row => !!r && typeof r === 'object' && USERNAME.test(String((r as Row).username))) : [])

function member(r: Row): CommunityMember {
  const frameMode = r.frame_mode === 'none' || r.frame_mode === 'custom' ? r.frame_mode : 'auto'
  return {
    username: String(r.username),
    avatarUrl: text(r.avatar_url),
    exclusiveAvatarSlug: text(r.exclusive_avatar_slug),
    frameMode,
    frameCosmeticId: frameMode === 'custom' ? text(r.cosmetic_frame_id) : null,
    bestStreak: int(r.best_streak),
    streak: int(r.streak),
    publicBuilds: int(r.public_builds),
  }
}

export function parseCommunityWeek(value: unknown): CommunityWeek {
  const r = (value && typeof value === 'object' ? value : {}) as Row
  return {
    weekStart: typeof r.week_start === 'string' ? r.week_start : '',
    creators: rows(r.creators).map(c => ({
      ...member(c),
      score: int(c.score), views: int(c.views), likes: int(c.likes), ratings: int(c.ratings),
      ratingPoints: int(c.rating_points), comments: int(c.comments), remixes: int(c.remixes), activeDays: int(c.active_days),
    })),
    streaks: rows(r.streaks).map(member).filter(m => m.streak > 0),
  }
}

export const parseCommunityMembers = (value: unknown): CommunityMember[] => rows(value).map(member)

export function parsePlayerPage(value: unknown): PlayerPage {
  const r = (value && typeof value === 'object' ? value : {}) as Row
  return {
    total: int(r.total),
    players: rows(r.players).map(p => ({
      ...member(p),
      likes: int(p.likes),
      joined: typeof p.joined === 'string' && !Number.isNaN(Date.parse(p.joined)) ? p.joined : null,
      ranks: parsePublicCustomRanks(p.ranks),
    })),
  }
}

function supabaseRpc(fn: string, params: Record<string, string> = {}) {
  const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('COMMUNITY_UNAVAILABLE')
  // GET: both functions are read-only, and the anonymous key is all they need,
  // so the page never loads the Supabase client for this.
  const query = new URLSearchParams(params).toString()
  return { url: `${url}/rest/v1/rpc/${fn}${query ? `?${query}` : ''}`, init: { headers: { apikey: key, Authorization: `Bearer ${key}` } } }
}

const isJson = (response: Response) => response.ok && (response.headers.get('Content-Type') ?? '').includes('json')

/**
 * The Worker answers /api/community-week from Cloudflare's edge cache, so
 * most visits never reach the database. Where it is not running (local dev)
 * or fails, the same read goes straight to Supabase.
 */
export async function fetchCommunityWeek(fetcher: typeof fetch = fetch): Promise<CommunityWeek> {
  try {
    const edge = await fetcher(`${import.meta.env.BASE_URL}api/community-week`)
    if (isJson(edge)) return parseCommunityWeek(await edge.json())
  } catch { /* fall through to Supabase */ }
  const { url, init } = supabaseRpc('get_community_week')
  const response = await fetcher(url, init)
  if (!response.ok) throw new Error('COMMUNITY_UNAVAILABLE')
  return parseCommunityWeek(await response.json())
}

/** Usernames start with the text (at least 2 usable characters), 10 at most. */
export async function searchCommunityProfiles(query: string, fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<CommunityMember[]> {
  const { url, init } = supabaseRpc('search_community_profiles', { p_query: query })
  const response = await fetcher(url, { ...init, signal })
  if (!response.ok) throw new Error('COMMUNITY_SEARCH_UNAVAILABLE')
  return parseCommunityMembers(await response.json())
}

/** The search sends only what the database would keep: lowercase [a-z0-9_-]. */
export const searchableQuery = (query: string) => query.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30)

/** Every player, 24 per page, in the chosen order. */
export async function listCommunityProfiles(sort: PlayerSort, page: number, fetcher: typeof fetch = fetch, signal?: AbortSignal): Promise<PlayerPage> {
  const { url, init } = supabaseRpc('list_community_profiles', { p_sort: sort, p_page: String(page) })
  const response = await fetcher(url, { ...init, signal })
  if (!response.ok) throw new Error('COMMUNITY_PLAYERS_UNAVAILABLE')
  return parsePlayerPage(await response.json())
}
