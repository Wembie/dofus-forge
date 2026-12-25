import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchCommunityWeek, parseCommunityWeek, searchCommunityProfiles, searchableQuery } from '../api.ts'
import { weekBounds } from '../rules.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const entry = (username: string, extra: Record<string, unknown> = {}) => ({
  username, avatar_url: null, exclusive_avatar_slug: null, frame_mode: 'auto', cosmetic_frame_id: null,
  best_streak: 12, streak: 3, public_builds: 2, ...extra,
})

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://x.supabase.co')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon')
})
afterEach(() => vi.unstubAllEnvs())

describe('parseCommunityWeek', () => {
  it('keeps the score breakdown and the member fields', () => {
    const week = parseCommunityWeek({
      week_start: '2026-12-21',
      creators: [entry('tinta', { score: 16, views: 1, likes: 1, ratings: 1, rating_points: 5, comments: 1, remixes: 1, active_days: 0 })],
      streaks: [entry('fan', { streak: 5 })],
    })
    expect(week.weekStart).toBe('2026-12-21')
    expect(week.creators[0]).toMatchObject({ username: 'tinta', score: 16, ratingPoints: 5, remixes: 1, publicBuilds: 2, bestStreak: 12 })
    expect(week.streaks[0]).toMatchObject({ username: 'fan', streak: 5 })
  })

  it('drops malformed rows and never trusts odd values', () => {
    const week = parseCommunityWeek({
      creators: [entry('<script>'), entry('ok_name', { score: -4, views: 'x', frame_mode: 'evil', cosmetic_frame_id: 'gold' }), null, 7],
      streaks: [entry('broken', { streak: 0 })],
    })
    expect(week.creators.map(c => c.username)).toEqual(['ok_name'])
    expect(week.creators[0]).toMatchObject({ score: 0, views: 0, frameMode: 'auto', frameCosmeticId: null })
    expect(week.streaks).toEqual([])
    expect(parseCommunityWeek(null)).toEqual({ weekStart: '', creators: [], streaks: [] })
  })
})

describe('fetchCommunityWeek', () => {
  it('uses the Worker edge answer when there is one', async () => {
    const fetcher = vi.fn(async () => json({ week_start: '2026-12-21', creators: [], streaks: [entry('fan')] }))
    const week = await fetchCommunityWeek(fetcher as never)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toMatch(/api\/community-week$/)
    expect(week.streaks).toHaveLength(1)
  })

  it('falls back to a read-only GET on Supabase when the Worker is not there', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response('<!doctype html>', { status: 200, headers: { 'Content-Type': 'text/html' } }))
      .mockResolvedValueOnce(json({ week_start: '2026-12-21', creators: [], streaks: [] }))
    await fetchCommunityWeek(fetcher)
    const [url, init] = fetcher.mock.calls[1]
    expect(url).toBe('https://x.supabase.co/rest/v1/rpc/get_community_week')
    expect(init.method).toBeUndefined()
    expect(init.headers).toMatchObject({ apikey: 'anon' })
  })

  it('reports a failure when both answers fail', async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(json({}, 503))
    await expect(fetchCommunityWeek(fetcher)).rejects.toThrow('COMMUNITY_UNAVAILABLE')
  })
})

describe('search', () => {
  it('sends only the characters a username can have', async () => {
    expect(searchableQuery('  Tinta%_Ocra! ')).toBe('tinta_ocra')
    const fetcher = vi.fn(async () => json([entry('tinta_ocra')]))
    const found = await searchCommunityProfiles('tinta', fetcher as never)
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toBe('https://x.supabase.co/rest/v1/rpc/search_community_profiles?p_query=tinta')
    expect(found.map(m => m.username)).toEqual(['tinta_ocra'])
  })

  it('fails loudly instead of showing no results', async () => {
    await expect(searchCommunityProfiles('ab', vi.fn(async () => json({}, 500)) as never)).rejects.toThrow('COMMUNITY_SEARCH_UNAVAILABLE')
  })
})

describe('weekBounds', () => {
  it('runs from Monday 00:00 UTC for seven days', () => {
    const { start, end } = weekBounds(Date.UTC(2026, 11, 25, 15))
    expect(new Date(start).toISOString()).toBe('2026-12-21T00:00:00.000Z')
    expect(end - start).toBe(7 * 86_400_000)
    expect(weekBounds(Date.UTC(2026, 11, 21, 0)).start).toBe(start)
    expect(weekBounds(Date.UTC(2026, 11, 20, 23, 59)).start).toBe(Date.UTC(2026, 11, 14))
  })
})

describe('players directory', () => {
  it('asks for one page in the chosen order and keeps the card fields', async () => {
    const { listCommunityProfiles } = await import('../api.ts')
    const fetcher = vi.fn(async () => json({ total: 30, players: [entry('tinta_ocra', { likes: 7, joined: '2026-08-04T10:00:00Z' }), entry('bad name')] }))
    const page = await listCommunityProfiles('streak', 1, fetcher as never)
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toBe('https://x.supabase.co/rest/v1/rpc/list_community_profiles?p_sort=streak&p_page=1')
    expect(page.total).toBe(30)
    expect(page.players).toEqual([expect.objectContaining({ username: 'tinta_ocra', likes: 7, joined: '2026-08-04T10:00:00Z', publicBuilds: 2 })])
  })

  it('drops an unreadable join date and reports a failed page', async () => {
    const { listCommunityProfiles, parsePlayerPage } = await import('../api.ts')
    expect(parsePlayerPage({ total: 'x', players: [entry('abc', { joined: 'soon' })] }).players[0].joined).toBeNull()
    await expect(listCommunityProfiles('builds', 0, vi.fn(async () => json({}, 500)) as never)).rejects.toThrow('COMMUNITY_PLAYERS_UNAVAILABLE')
  })

  it('keeps valid public ranks in order and drops malformed ones', async () => {
    const { parsePlayerPage } = await import('../api.ts')
    const rank = (name: string, extra = {}) => ({ rank_name: name, rank_description: '', rank_icon: 'anvil', rank_color: '#aabbcc', badge_style: 'standard', ...extra })
    const page = parsePlayerPage({ total: 2, players: [
      entry('tinta_ocra', { ranks: [rank('Cartographer'), rank('Broken', { rank_icon: 'not-an-icon' }), rank('Founder')] }),
      entry('savia_lenta', { ranks: 'nope' }),
    ] })
    expect(page.players[0].ranks.map(r => r.name)).toEqual(['Cartographer', 'Founder'])
    expect(page.players[1].ranks).toEqual([])
  })
})
