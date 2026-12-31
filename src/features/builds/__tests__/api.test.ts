import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createSupabaseMock, opArgs } from '@/test/supabaseMock.ts'

const supabaseState = vi.hoisted(() => ({ get: (): Promise<unknown> => Promise.reject(new Error('not set')) }))
vi.mock('@/lib/supabase.ts', () => ({ getSupabase: () => supabaseState.get() }))

import {
  fetchPublicBuilds, publishedAt, fetchMyLike, fetchBuildSummary, fetchUserCollections,
  fetchCollection, updateBuild, setBuildTags, submitReport, MAX_BUILD_TAGS, subscribeToNotifications,
  fetchBuildById, fetchComments, fetchBuildHistory, fetchNotifications, setBuildFeatured, moderateContent,
  BUILD_LINK_HEADER, fetchVersionSnapshot, recordBuildView, fetchViewerState, fetchProfileSummary, fetchCommunityStats,
  fetchUnreadNotificationCount, followUser, toggleBuildLike, toggleBuildBookmark, toggleCommentLike,
  rateBuild, fetchMyRating, fetchRatingSummary,
  publishBuild, fetchMyBuilds, fetchMyBookmarkedBuilds, fetchForks, fetchPinnedBuild, fetchProfileByUsername,
} from '../api.ts'
import { readFileSync } from 'node:fs'
import type { BuildSnapshot } from '@/store/buildStore.ts'

let mock: ReturnType<typeof createSupabaseMock>

beforeEach(() => {
  mock = createSupabaseMock()
  supabaseState.get = () => Promise.resolve(mock.client)
})

const snap = (extra: Partial<BuildSnapshot> = {}): BuildSnapshot =>
  ({ v: 1, c: 'iop', l: 200, g: 'm', a: [0, 0, 0, 0, 0, 0], s: 0, e: [1, null], ...extra }) as BuildSnapshot

describe('guard: supabase-js failing to load', () => {
  it('returns each function\'s failure value instead of rejecting', async () => {
    supabaseState.get = () => Promise.reject(new Error('chunk failed'))
    await expect(fetchPublicBuilds({ sort: 'rating', page: 0 })).resolves.toEqual({ data: [], error: 'chunk failed', count: null })
    await expect(fetchMyLike('b', 'u')).resolves.toBe(false)
  })
})

describe('fetchPublicBuilds tag filter', () => {
  it('filters through a separate aliased !inner embed so cards keep all their tags', async () => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'likes', page: 0, tagId: 7 })
    const call = mock.callsTo('builds')[0]
    expect(String(opArgs(call, 'select')?.[0])).toContain('filter_tag:build_tags!inner(tag_id)')
    expect(String(opArgs(call, 'select')?.[0])).toContain('build_tags(tags(id, name, category))')
    expect(call.ops).toContainEqual(['eq', ['filter_tag.tag_id', 7]])
  })

  it('asks for the exact total only on the first page', async () => {
    mock.on('builds', { data: [], count: 40 })
    await expect(fetchPublicBuilds({ sort: 'likes', page: 0 })).resolves.toMatchObject({ count: 40 })
    await expect(fetchPublicBuilds({ sort: 'likes', page: 1 })).resolves.toMatchObject({ count: null })
    expect(opArgs(mock.callsTo('builds')[0], 'select')?.[1]).toEqual({ count: 'exact' })
    expect(opArgs(mock.callsTo('builds')[1], 'select')?.[1]).toBeUndefined()
  })

  it('filters by level range on the level column only when a bound is given', async () => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'recent', page: 0, minLevel: 150, maxLevel: 199 })
    await fetchPublicBuilds({ sort: 'recent', page: 0, minLevel: null })
    const [ranged, open] = mock.callsTo('builds')
    expect(ranged.ops).toContainEqual(['gte', ['level', 150]])
    expect(ranged.ops).toContainEqual(['lte', ['level', 199]])
    expect(open.ops.some(([name]) => name === 'gte' || name === 'lte')).toBe(false)
  })

  it.each([
    ['Iop Strength 12/6/3', 'Iop:* & Strength:* & 12:* <-> 6:* <-> 3:*'],
    ['Cra Chance-Agility 11/6/6 · Lvl 150', 'Cra:* & Chance:* <-> Agility:* & 11:* <-> 6:* <-> 6:* & Lvl:* & 150:*'],
    ["d'Ogrest", 'd:* <-> Ogrest:*'],
    ['  Empu  épée 12/', 'Empu:* & épée:* & 12:*'],
    ["a & !b | (c:*) \\'", 'a:* & b:* & c:*'],
  ])('searches %s by its words, split at punctuation like the index', async (search, query) => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'likes', page: 0, search })
    expect(opArgs(mock.callsTo('builds')[0], 'textSearch')).toEqual(['search_vector', query, { config: 'simple' }])
  })

  it('ignores a search without letters or digits', async () => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'likes', page: 0, search: ' /-- ' })
    expect(opArgs(mock.callsTo('builds')[0], 'textSearch')).toBeUndefined()
  })

  it('does not add the filter embed without a tag', async () => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'likes', page: 0 })
    expect(String(opArgs(mock.callsTo('builds')[0], 'select')?.[0])).not.toContain('filter_tag')
  })
})

describe('fetchPublicBuilds people-I-follow feed', () => {
  // following_builds() is chained like a table: route it through the same recording builder.
  const useRpcBuilder = () => {
    const rpcCalls: unknown[][] = []
    mock.client.rpc = vi.fn((...args: unknown[]) => { rpcCalls.push(args); return mock.client.from('rpc:following_builds') }) as never
    return rpcCalls
  }

  it('reads following_builds() with the card columns, public only, newest first', async () => {
    const rpcCalls = useRpcBuilder()
    mock.on('rpc:following_builds', { data: [], count: 3 })
    await expect(fetchPublicBuilds({ sort: 'recent', page: 0, following: true, classSlug: 'cra' })).resolves.toMatchObject({ count: 3 })
    expect(rpcCalls[0]).toEqual(['following_builds', {}, { get: true, count: 'exact' }])
    expect(mock.callsTo('builds')).toHaveLength(0)
    const call = mock.callsTo('rpc:following_builds')[0]
    expect(String(opArgs(call, 'select')?.[0])).toContain('profiles!builds_user_id_fkey')
    expect(call.ops).toContainEqual(['eq', ['visibility', 'public']])
    expect(call.ops).toContainEqual(['eq', ['class_slug', 'cra']])
    expect(call.ops).toContainEqual(['order', ['first_published_at', { ascending: false }]])
  })

  it('pages with range and skips the count after the first page', async () => {
    const rpcCalls = useRpcBuilder()
    mock.on('rpc:following_builds', { data: [], count: null })
    await fetchPublicBuilds({ sort: 'recent', page: 2, following: true })
    expect(rpcCalls[0]).toEqual(['following_builds', {}, { get: true }])
    expect(opArgs(mock.callsTo('rpc:following_builds')[0], 'range')).toEqual([48, 71])
  })

  it('keeps the regular feed on the builds table', async () => {
    const rpcCalls = useRpcBuilder()
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'recent', page: 0, following: false })
    expect(rpcCalls).toHaveLength(0)
    expect(mock.callsTo('builds')).toHaveLength(1)
  })
})

describe('half-star ratings', () => {
  it.each([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5])('sends %s unchanged, including all legacy integer scores', async rating => {
    await expect(rateBuild('b1', 'u1', rating)).resolves.toEqual({ error: null })
    expect(opArgs(mock.callsTo('build_ratings')[0], 'upsert')?.[0]).toEqual({ build_id: 'b1', user_id: 'u1', rating })
  })

  it.each([0, -0.5, 0.25, 1.25, 2.49, 5.5, NaN, Infinity])('rejects an invalid score before writing: %s', async rating => {
    await expect(rateBuild('b1', 'u1', rating)).resolves.toEqual({ error: 'invalid_rating' })
    expect(mock.calls).toHaveLength(0)
  })

  it('reads the saved fraction and authoritative average without rounding them', async () => {
    mock.on('build_ratings', { data: { rating: 4.5 } })
    mock.on('builds', { data: { avg_rating: 4.25, rating_count: 4 } })
    await expect(fetchMyRating('b1', 'u1')).resolves.toBe(4.5)
    await expect(fetchRatingSummary('b1')).resolves.toEqual({ avg_rating: 4.25, rating_count: 4 })
    expect(opArgs(mock.callsTo('builds')[0], 'select')?.[0]).toBe('avg_rating, rating_count')
    expect(opArgs(mock.callsTo('builds')[0], 'setHeader')).toEqual([BUILD_LINK_HEADER, 'b1'])
  })

  it('preserves a fractional vote returned by the combined viewer RPC', async () => {
    mock.client.rpc.mockResolvedValueOnce({ data: { rating: 1.5 }, error: null } as never)
    expect((await fetchViewerState('b1', 'u1'))?.rating).toBe(1.5)
  })

  it('reports a failed write and leaves aggregate refresh failures as a read failure', async () => {
    mock.on('build_ratings', { error: { message: 'offline' } })
    mock.on('builds', { error: { message: 'offline' } })
    await expect(rateBuild('b1', 'u1', 2.5)).resolves.toEqual({ error: 'offline' })
    await expect(fetchRatingSummary('b1')).resolves.toBeNull()
  })
})

describe('card lists fetch only the equipment of each snapshot', () => {
  it('selects snapshot->e and rebuilds a minimal snapshot from the row columns', async () => {
    mock.on('builds', { data: [{ id: 'b1', class_slug: 'cra', level: 180, gender: 'female', e: [5, null, 'x'] }], count: 1 })
    const { data } = await fetchPublicBuilds({ sort: 'likes', page: 0 })
    const select = String(opArgs(mock.callsTo('builds')[0], 'select')?.[0])
    expect(select).toContain('e:snapshot->e')
    expect(select).not.toMatch(/(^|, )snapshot(,|$)/)
    expect(data[0].snapshot).toMatchObject({ v: 1, c: 'cra', l: 180, g: 'f' })
    expect(data[0].snapshot.e.slice(0, 3)).toEqual([5, null, null])
    expect(data[0]).not.toHaveProperty('e')
  })

  it('keeps the Dracorunes, so a card counts them in its stats like the build page', async () => {
    mock.on('builds', { data: [{ id: 'b1', class_slug: 'sram', level: 200, gender: 'male', e: [5], r: { hat: { strength: 10 } }, dr: { hat: { i: 5, k: 'ebony' } } }], count: 1 })
    const { data } = await fetchPublicBuilds({ sort: 'likes', page: 0 })
    const select = String(opArgs(mock.callsTo('builds')[0], 'select')?.[0])
    expect(select).toContain('dr:snapshot->dr')
    expect(data[0].snapshot.dr).toEqual({ hat: { i: 5, k: 'ebony', f: undefined, t: undefined } })
    expect(data[0].snapshot.r).toEqual({ hat: { strength: 10 } })
    expect(data[0]).not.toHaveProperty('dr')
  })

  it('still fetches the full snapshot for one build', async () => {
    mock.on('builds', { data: { id: 'b1', snapshot: { v: 1, c: 'iop', l: 200, a: [1, 0, 0, 0, 0, 0], s: 0, e: [] } } })
    const { data } = await fetchBuildById('b1')
    const select = String(opArgs(mock.callsTo('builds')[0], 'select')?.[0])
    expect(select).toMatch(/, snapshot(,|$)/)
    expect(select).toMatch(/updated_at/)
    expect(data?.snapshot.a[0]).toBe(1)
  })

  it('tells a missing build apart from a failed request', async () => {
    mock.on('builds', { data: null })
    expect(await fetchBuildById('b1')).toEqual({ data: null, error: null })
    expect(mock.callsTo('builds')[0].ops.some(([op]) => op === 'maybeSingle')).toBe(true)
  })

  it('treats a malformed id as missing', async () => {
    mock.on('builds', { error: { code: '22P02', message: 'invalid input syntax for type uuid' } })
    expect(await fetchBuildById('not-a-uuid')).toEqual({ data: null, error: null })
  })
})

describe('build history', () => {
  it('lists versions with their level only, no snapshots', async () => {
    mock.on('build_snapshots', { data: [{ id: 'v1', label: null, created_at: 't', l: 150 }, { id: 'v2', label: 'x', created_at: 't', l: null }] })
    const { data } = await fetchBuildHistory('b1')
    expect(String(opArgs(mock.callsTo('build_snapshots')[0], 'select')?.[0])).toBe('id, label, created_at, l:snapshot->l')
    expect(data).toEqual([{ id: 'v1', label: null, created_at: 't', level: 150 }, { id: 'v2', label: 'x', created_at: 't', level: 200 }])
  })

  it('loads a version snapshot once and reuses it', async () => {
    mock.on('build_snapshots', { data: { snapshot: { v: 1, c: 'iop', l: 199, a: [], s: 0, e: [] } } })
    const first = await fetchVersionSnapshot('b1', 'cache-v')
    const again = await fetchVersionSnapshot('b1', 'cache-v')
    expect(first?.l).toBe(199)
    expect(again).toBe(first)
    expect(mock.callsTo('build_snapshots')).toHaveLength(1)
    expect(opArgs(mock.callsTo('build_snapshots')[0], 'setHeader')).toEqual(['x-build-id', 'b1'])
  })

  it('reads a version only as part of its own build', async () => {
    mock.on('build_snapshots', { data: { snapshot: { v: 1, c: 'iop', l: 10, a: [], s: 0, e: [] } } })
    await fetchVersionSnapshot('build-a', 'v-of-a')
    await fetchVersionSnapshot('build-b', 'v-of-a')
    expect(mock.callsTo('build_snapshots').map(c => c.ops.filter(([op]) => op === 'eq').map(([, args]) => args)))
      .toEqual(['build-a', 'build-b'].map(id => [['id', 'v-of-a'], ['build_id', id]]))
  })

  it('retries a version snapshot that failed to load', async () => {
    await expect(fetchVersionSnapshot('b1', 'missing-v')).resolves.toBeNull()
    await new Promise(r => setTimeout(r, 0))
    await fetchVersionSnapshot('b1', 'missing-v')
    expect(mock.callsTo('build_snapshots')).toHaveLength(2)
  })
})

describe('fetchBuildSummary (remix original)', () => {
  const row = (visibility: string, user_id: string) => ({ id: 'o', name: 'Orig', visibility, user_id, profiles: { username: 'ana', display_name: null } })

  it('shows a public original', async () => {
    mock.on('builds', { data: row('public', 'ana-id') })
    await expect(fetchBuildSummary('o', 'me')).resolves.toEqual({ id: 'o', name: 'Orig', profiles: { username: 'ana', display_name: null } })
  })

  it('hides someone else\'s unlisted original', async () => {
    mock.on('builds', { data: row('unlisted', 'ana-id') })
    await expect(fetchBuildSummary('o', 'me')).resolves.toBeNull()
    await expect(fetchBuildSummary('o', null)).resolves.toBeNull()
  })

  it('shows your own unlisted original', async () => {
    mock.on('builds', { data: row('unlisted', 'me') })
    await expect(fetchBuildSummary('o', 'me')).resolves.not.toBeNull()
  })
})

describe('collections: visible builds only', () => {
  const b = (id: string, visibility: string, user_id: string) => ({ id, visibility, user_id })

  it('counts only builds the viewer may see (public or their own)', async () => {
    mock.on('collections', {
      data: [{
        id: 'c1', user_id: 'owner', name: 'C', description: null, is_public: true, updated_at: '',
        visible: [
          { builds: b('1', 'public', 'x') },
          { builds: null },                       // private build hidden by RLS
          { builds: b('3', 'unlisted', 'x') },    // someone else's unlisted
          { builds: b('4', 'unlisted', 'owner') }, // the collection owner's own unlisted
          { builds: b('5', 'unlisted', 'viewer') },
        ],
      }],
    })
    const { data } = await fetchUserCollections('owner', true, 'viewer')
    expect(data[0].build_count).toBe(2)
    expect(data[0]).not.toHaveProperty('visible')
  })

  it('fetchCollection drops other people\'s unlisted builds and keeps position order', async () => {
    const full = (id: string, visibility: string, user_id: string) => ({ ...b(id, visibility, user_id), name: id })
    mock.on('collections', {
      data: {
        id: 'c1', user_id: 'owner', name: 'C', description: null, is_public: true, updated_at: '', profiles: null,
        visible: [],
        entries: [
          { position: 2, added_at: '2026-01-02', builds: full('b', 'public', 'x') },
          { position: 1, added_at: '2026-01-01', builds: full('a', 'public', 'x') },
          { position: 3, added_at: '2026-01-03', builds: full('hidden', 'unlisted', 'x') },
        ],
      },
    })
    const { data } = await fetchCollection('c1', 'viewer')
    expect(data?.builds.map(x => x.id)).toEqual(['a', 'b'])
    expect((await fetchCollection('c1', 'owner')).data?.builds.map(x => x.id)).toEqual(['a', 'b', 'hidden'])
  })
})

it('the history hint takes its number from HISTORY_LIMIT, in every language', () => {
  for (const lang of ['en', 'es', 'fr', 'pt']) {
    const hint = JSON.parse(readFileSync(`public/locales/${lang}/translation.json`, 'utf8')).build_history_hint as string
    expect(hint).toContain('{{max}}')
    expect(hint).not.toMatch(/\d/)
  }
})

describe('updateBuild', () => {
  const opts = (snapshot: BuildSnapshot) => ({ name: 'N', visibility: 'public' as const, classSlug: 'iop', gender: 'male' as const, level: 200, gameVersion: 'x', snapshot })

  it('is a single request: the database archives the replaced version', async () => {
    mock.on('builds', { data: [{ id: 'b1' }] }, 'update')
    await expect(updateBuild('b1', opts(snap()))).resolves.toEqual({ error: null })
    expect(mock.calls).toHaveLength(1)
    expect(mock.callsTo('build_snapshots')).toHaveLength(0)
  })

  it('reports a failed update or one that touched no row', async () => {
    mock.on('builds', { error: { message: 'infinite recursion detected in policy', code: '42P17' } }, 'update')
    await expect(updateBuild('b1', opts(snap()))).resolves.toEqual({ error: 'infinite recursion detected in policy' })
    const noRow = createSupabaseMock()
    noRow.on('builds', { data: [] }, 'update')
    supabaseState.get = async () => noRow.client
    await expect(updateBuild('b1', opts(snap()))).resolves.toEqual({ error: 'not_updated' })
  })
})

describe('first publication date', () => {
  const orders = (call: { ops: [string, unknown[]][] }) => call.ops.filter(([op]) => op === 'order').map(([, args]) => args)

  it('sorts Recent by the day a build was published, not the day its draft was saved', async () => {
    mock.on('builds', { data: [{ id: 'b1', e: [], created_at: '2026-01-01', first_published_at: '2026-12-01' }], count: 1 })
    const { data } = await fetchPublicBuilds({ sort: 'recent', page: 0 })
    const call = mock.callsTo('builds')[0]
    expect(String(opArgs(call, 'select')?.[0])).toContain('created_at, first_published_at')
    expect(orders(call)).toEqual([['first_published_at', { ascending: false }], ['id', { ascending: true }]])
    expect(publishedAt(data[0])).toBe('2026-12-01')
    expect(publishedAt({ created_at: '2026-01-01', first_published_at: null })).toBe('2026-01-01')
  })

  it('lists the remixes of a build by the day they were published, on both databases', async () => {
    let migrated = true
    mock.on('builds', call => !migrated && String(opArgs(call, 'select')?.[0]).includes('first_published_at')
      ? { error: { code: '42703', message: 'column builds.first_published_at does not exist' } }
      : { data: [], count: 0 })
    await fetchForks('b1')
    expect(orders(mock.callsTo('builds')[0])).toEqual([['first_published_at', { ascending: false }]])
    migrated = false
    expect((await fetchForks('b1')).error).toBeNull()
    expect(orders(mock.callsTo('builds')[2])).toEqual([['created_at', { ascending: false }]])
  })

  it('sorts by the save date while the column is missing', async () => {
    mock.on('builds', call => String(opArgs(call, 'select')?.[0]).includes('first_published_at')
      ? { error: { code: '42703', message: 'column builds.first_published_at does not exist' } }
      : { data: [{ id: 'b1', e: [], created_at: '2026-01-01' }], count: 1 })
    const { data, error } = await fetchPublicBuilds({ sort: 'recent', page: 0 })
    expect(error).toBeNull()
    expect(orders(mock.callsTo('builds')[1])).toEqual([['created_at', { ascending: false }], ['id', { ascending: true }]])
    expect(publishedAt(data[0])).toBe('2026-01-01')
    await fetchPublicBuilds({ sort: 'likes', page: 0 })
    expect(orders(mock.callsTo('builds')[3])[0]).toEqual(['like_count', { ascending: false }])
  })
})

describe('build game versions', () => {
  const versions = { game_version: '3.8.0.0', created_game_version: '3.7.12.12' }

  it('keeps origin and saved versions on list and detail rows without extra requests', async () => {
    mock.on('builds', call => ({ data: call.ops.some(([op]) => op === 'maybeSingle')
      ? { id: 'b1', snapshot: snap(), ...versions }
      : [{ id: 'b1', class_slug: 'iop', level: 200, e: [], ...versions }] }))
    expect((await fetchPublicBuilds({ sort: 'recent', page: 0 })).data[0]).toMatchObject(versions)
    expect((await fetchBuildById('b1')).data).toMatchObject(versions)
    for (const call of mock.callsTo('builds')) {
      expect(opArgs(call, 'select')?.[0]).toContain('game_version, created_game_version')
    }
    expect(mock.calls).toHaveLength(2)
  })

  it.each(['42703', 'PGRST204'])('retries legacy reads only when the origin column is missing (%s)', async code => {
    mock.on('builds', call => String(opArgs(call, 'select')?.[0]).includes('created_game_version')
      ? { error: { code, message: 'column builds.created_game_version does not exist' } }
      : { data: [{ id: 'b1', game_version: '3.7.12.12', e: [] }], count: 1 })
    const result = await fetchPublicBuilds({ sort: 'recent', page: 0, tagId: 7 })
    expect(result.error).toBeNull()
    expect(result.data[0]).toMatchObject({ game_version: '3.7.12.12' })
    expect(result.data[0].created_game_version).toBeUndefined()
    expect(mock.calls).toHaveLength(2)
    expect(opArgs(mock.calls[1], 'select')?.[0]).toContain('filter_tag:build_tags!inner(tag_id)')
  })

  it.each(['42501', '42P17', 'NETWORK'])('does not retry unrelated failures (%s)', async code => {
    mock.on('builds', { error: { code, message: 'created_game_version read failed' } })
    expect((await fetchBuildById('b1')).error).toBe('created_game_version read failed')
    expect(mock.calls).toHaveLength(1)
  })

  it('covers nested collection, bookmark, remix and library queries during rollout', async () => {
    const error = { code: '42703', message: 'column builds.created_game_version does not exist' }
    for (const table of ['builds', 'collections', 'build_bookmarks']) {
      mock.on(table, call => String(opArgs(call, 'select')?.[0]).includes('created_game_version')
        ? { error } : { data: table === 'collections' ? null : [] })
    }
    await fetchCollection('c1', 'u1')
    await fetchMyBookmarkedBuilds('u1')
    await fetchMyBuilds('u1')
    await fetchForks('b1')
    expect(mock.calls).toHaveLength(8)
    for (const call of mock.calls.filter((_, i) => i % 2 === 1)) {
      expect(opArgs(call, 'select')?.[0]).toContain('game_version')
      expect(opArgs(call, 'select')?.[0]).not.toContain('created_game_version')
    }
  })

  it('leaves origin capture to the server and updates only the saved data version', async () => {
    mock.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } } as never)
    mock.on('builds', { data: { id: 'b1', slug: 'build' } }, 'insert')
    mock.on('builds', { data: [{ id: 'b1' }] }, 'update')
    const opts = { name: 'N', visibility: 'public' as const, classSlug: 'iop', gender: 'male' as const, level: 200, gameVersion: '3.8.0.0', snapshot: snap() }
    expect((await publishBuild(opts)).error).toBeNull()
    expect((await updateBuild('b1', opts)).error).toBeNull()
    for (const [i, op] of ['insert', 'update'].entries()) {
      const payload = opArgs(mock.callsTo('builds')[i], op)?.[0]
      expect(payload).toMatchObject({ game_version: '3.8.0.0' })
      expect(payload).not.toHaveProperty('created_game_version')
    }
  })
})

describe('round trips saved on the detail and profile pages', () => {
  it('skips record_view for a build already viewed this hour in the session', async () => {
    const store = new Map<string, string>()
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } })
    await recordBuildView('view-b', null)
    await recordBuildView('view-b', null)
    expect(mock.client.rpc).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('reads the viewer state in one RPC', async () => {
    mock.client.rpc.mockResolvedValueOnce({ data: { liked: true, bookmarked: false, rating: 3, comment_likes: ['c1'] }, error: null } as never)
    const s = await fetchViewerState('b1', 'u1')
    expect(s).toEqual({ liked: true, bookmarked: false, rating: 3, commentLikes: new Set(['c1']) })
    expect(mock.calls).toHaveLength(0)
  })

  it('falls back to the separate viewer queries when the RPC is missing', async () => {
    mock.client.rpc.mockResolvedValueOnce({ data: null, error: { message: 'not found', code: 'PGRST202' } } as never)
    mock.on('build_likes', { data: { user_id: 'u1' } })
    const s = await fetchViewerState('b1', 'u1')
    expect(s?.liked).toBe(true)
    expect(mock.callsTo('build_likes')).toHaveLength(1)
    expect(mock.callsTo('build_ratings')).toHaveLength(1)
  })

  it('tells a viewer state it could not read from one with nothing liked', async () => {
    mock.client.rpc.mockResolvedValueOnce({ data: null, error: { message: 'timeout', code: '57014' } } as never)
    await expect(fetchViewerState('b1', 'u1')).resolves.toBeNull()
    expect(mock.calls).toHaveLength(0)
    supabaseState.get = () => Promise.reject(new Error('chunk failed'))
    await expect(fetchViewerState('b1', 'u1')).resolves.toBeNull()
  })

  it('takes a like, bookmark or comment like that is already saved as done', async () => {
    for (const table of ['build_likes', 'build_bookmarks', 'comment_likes']) mock.on(table, { error: { code: '23505', message: 'duplicate key' } }, 'insert')
    await expect(toggleBuildLike('b1', 'u1', false)).resolves.toEqual({ error: null, already: true })
    await expect(toggleBuildBookmark('b1', 'u1', false)).resolves.toEqual({ error: null })
    await expect(toggleCommentLike('c1', 'u1', false)).resolves.toEqual({ error: null, already: true })
  })

  it('takes a follow that is already saved as done', async () => {
    mock.on('follows', { error: { code: '23505', message: 'duplicate key' } }, 'insert')
    await expect(followUser('u1', 'u2')).resolves.toEqual({ error: null, already: true })
  })

  it('tells an unread count it could not read from zero', async () => {
    await expect(fetchUnreadNotificationCount('u1')).resolves.toBe(0)
    mock.on('notifications', { error: { message: 'timeout' } })
    await expect(fetchUnreadNotificationCount('u1')).resolves.toBeNull()
  })

  it('reads the profile summary in one RPC, or falls back', async () => {
    mock.client.rpc.mockResolvedValueOnce({
      data: {
        ranks: [{ rank_name: 'x' }], build_count: 2, like_count: 5, comment_count: 1,
        login_streak_best: 45, exclusive_avatar_slug: 'kerubim', exclusive_banner_slug: null,
      },
      error: null,
    } as never)
    await expect(fetchProfileSummary('u1')).resolves.toEqual({
      stats: { buildCount: 2, likeCount: 5 }, commentCount: 1, viewCount: null, remixCount: null, ranks: [{ rank_name: 'x' }],
      loginStreakBest: 45, exclusiveAvatarSlug: 'kerubim', exclusiveBannerSlug: null, frameMode: 'auto', frameCosmeticId: null, combined: true,
    })
    mock.client.rpc.mockResolvedValueOnce({ data: null, error: { message: 'not found' } } as never)
    await expect(fetchProfileSummary('u1')).resolves.toMatchObject({ combined: false, ranks: [], loginStreakBest: 0, viewCount: null, remixCount: null })
  })

  it('reads the views and remixes a profile received', async () => {
    mock.client.rpc.mockResolvedValueOnce({
      data: { build_count: 2, like_count: 5, comment_count: 1, view_count: 1530, remix_count: 4 },
      error: null,
    } as never)
    await expect(fetchProfileSummary('u1')).resolves.toMatchObject({ viewCount: 1530, remixCount: 4, combined: true })
    mock.client.rpc.mockResolvedValueOnce({ data: { build_count: 0, view_count: 0, remix_count: 0 }, error: null } as never)
    await expect(fetchProfileSummary('u1')).resolves.toMatchObject({ viewCount: 0, remixCount: 0 })
    mock.client.rpc.mockRejectedValueOnce(new Error('offline') as never)
    await expect(fetchProfileSummary('u1')).resolves.toMatchObject({ viewCount: null, remixCount: null, combined: false, commentCount: 0 })
  })

  it('reuses the community stats for 5 minutes', async () => {
    mock.client.rpc.mockResolvedValue({ data: [{ users_count: 7 }], error: null } as never)
    const first = await fetchCommunityStats()
    const second = await fetchCommunityStats()
    expect(first.data?.usersCount).toBe(7)
    expect(second.data).toBe(first.data)
    expect(mock.client.rpc).toHaveBeenCalledTimes(1)
  })
})

describe('publishing a remix', () => {
  const opts = { name: 'N', visibility: 'public' as const, classSlug: 'iop', gender: 'male' as const, level: 200, gameVersion: '3.8.0.0', snapshot: snap(), forkOf: 'gone' }
  const forks = () => mock.callsTo('builds').map(c => (opArgs(c, 'insert')?.[0] as { fork_of: unknown }).fork_of)
  beforeEach(() => mock.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } } as never))

  it('publishes without the link when the original was deleted', async () => {
    mock.on('builds', call => ((opArgs(call, 'insert')?.[0] as { fork_of: unknown }).fork_of
      ? { error: { code: '23503', message: 'violates foreign key constraint "builds_fork_of_fkey"' } }
      : { data: { id: 'b1', slug: null } }), 'insert')
    await expect(publishBuild(opts)).resolves.toEqual({ data: { id: 'b1', slug: null }, error: null })
    expect(forks()).toEqual(['gone', null])
  })

  it('does not try again after any other error', async () => {
    mock.on('builds', { error: { code: 'P0001', message: 'BUILD_LIMIT_REACHED' } }, 'insert')
    await expect(publishBuild(opts)).resolves.toEqual({ data: null, error: 'BUILD_LIMIT_REACHED' })
    expect(forks()).toEqual(['gone'])
  })
})

describe('setBuildTags', () => {
  it('replaces the tags and caps them at MAX_BUILD_TAGS', async () => {
    await setBuildTags('b1', [1, 2, 3, 4, 5, 6, 7])
    expect(mock.callsTo('build_tags', 'delete')).toHaveLength(1)
    const rows = opArgs(mock.callsTo('build_tags', 'upsert')[0], 'upsert')?.[0] as unknown[]
    expect(rows).toHaveLength(MAX_BUILD_TAGS)
  })

  it('leaves the old tags alone when the new ones cannot be saved', async () => {
    mock.on('build_tags', { error: { message: 'offline' } }, 'upsert')
    await expect(setBuildTags('b1', [1, 2])).resolves.toEqual({ error: 'offline' })
    expect(mock.callsTo('build_tags', 'delete')).toHaveLength(0)
  })

  it('removes only the tags that are no longer chosen', async () => {
    await expect(setBuildTags('b1', [1, 2])).resolves.toEqual({ error: null })
    expect(mock.callsTo('build_tags', 'delete')[0].ops).toContainEqual(['not', ['tag_id', 'in', '(1,2)']])
  })

  it('only deletes when clearing all tags', async () => {
    await setBuildTags('b1', [])
    expect(mock.callsTo('build_tags').map(c => c.ops)).toEqual([[['delete', []], ['eq', ['build_id', 'b1']]]])
  })
})

describe('submitReport', () => {
  it('maps a unique violation to "duplicate"', async () => {
    mock.on('comment_reports', { error: { message: 'dup', code: '23505' } })
    await expect(submitReport('u', { kind: 'comment', id: 'c' }, 'spam', null)).resolves.toEqual({ error: 'duplicate' })
  })

  it('trims and caps the detail at 500 characters', async () => {
    await submitReport('u', { kind: 'build', id: 'b' }, 'other', `  ${'x'.repeat(600)}  `)
    const row = opArgs(mock.callsTo('build_reports', 'insert')[0], 'insert')?.[0] as { detail: string }
    expect(row.detail).toHaveLength(500)
  })
})

describe('subscribeToNotifications', () => {
  it('joins the private broadcast topic of the user, reports liveness and unsubscribes cleanly', async () => {
    const onInsert = vi.fn()
    const onLive = vi.fn()
    const stop = subscribeToNotifications('u1', onInsert, onLive)
    await vi.waitFor(() => expect(mock.channel.subscribe).toHaveBeenCalled())
    expect(mock.client.realtime.setAuth).toHaveBeenCalled()
    expect(mock.client.channel).toHaveBeenCalledWith('notifications:u1', { config: { private: true } })
    const [event, filter, handler] = mock.channel.on.mock.calls[0] as unknown as [string, Record<string, string>, () => void]
    expect(event).toBe('broadcast')
    expect(filter).toEqual({ event: 'notification' })
    handler()
    expect(onInsert).toHaveBeenCalledTimes(1)
    const onStatus = (mock.channel.subscribe.mock.calls[0] as unknown as [(s: string) => void])[0]
    onStatus('SUBSCRIBED')
    onStatus('CHANNEL_ERROR')
    expect(onLive.mock.calls).toEqual([[true], [false]])
    stop()
    onStatus('CLOSED')
    expect(onLive).toHaveBeenCalledTimes(2)
    expect(mock.client.removeChannel).toHaveBeenCalledTimes(1)
  })

  it('never subscribes if stopped before supabase-js loaded', async () => {
    let release: (v: unknown) => void = () => {}
    supabaseState.get = () => new Promise(r => { release = r })
    const stop = subscribeToNotifications('u1', () => {})
    stop()
    release(mock.client)
    await new Promise(r => setTimeout(r, 0))
    expect(mock.client.channel).not.toHaveBeenCalled()
  })
})

describe('updateBuild result', () => {
  const opts = { name: 'N', visibility: 'public' as const, classSlug: 'iop', gender: 'male' as const, level: 200, gameVersion: 'x', snapshot: snap() }

  it('reports an update that touched no row (not yours / deleted) as an error', async () => {
    mock.on('builds', { data: [] }, 'update')
    await expect(updateBuild('someone-elses', opts)).resolves.toEqual({ error: 'not_updated' })
  })

  it('succeeds when the row was updated', async () => {
    mock.on('builds', { data: [{ id: 'b1' }] }, 'update')
    await expect(updateBuild('b1', opts)).resolves.toEqual({ error: null })
  })

  it('returns the new edit time, which versions the share card', async () => {
    mock.on('builds', { data: [{ id: 'b1', updated_at: '2026-12-27T10:00:00Z' }] }, 'update')
    await expect(updateBuild('b1', opts)).resolves.toEqual({ error: null, updatedAt: '2026-12-27T10:00:00Z' })
  })
})

describe('fetchPublicBuilds ordering', () => {
  it('breaks ties by id so offset pages never repeat or skip builds', async () => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'views', page: 1 })
    const orders = mock.callsTo('builds')[0].ops.filter(([op]) => op === 'order').map(([, args]) => args[0])
    expect(orders).toEqual(['view_count', 'id'])
  })

  it('top rated uses the vote-weighted score, then the number of ratings', async () => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'rating', page: 0 })
    const orders = mock.callsTo('builds')[0].ops.filter(([op]) => op === 'order').map(([, args]) => args)
    expect(orders).toEqual([
      ['rating_score', { ascending: false }],
      ['rating_count', { ascending: false }],
      ['id', { ascending: true }],
    ])
  })
})

describe('unlisted builds: opened by link', () => {
  const header = (table: string) => opArgs(mock.callsTo(table)[0], 'setHeader')

  it('every query about one build names it in the link header', async () => {
    mock.on('builds', { data: { id: 'b1', snapshot: snap() } })
    await fetchBuildById('b1')
    await fetchBuildSummary('b2', null)
    await fetchComments('b3')
    await fetchBuildHistory('b4')
    expect(BUILD_LINK_HEADER).toBe('x-build-id')
    expect(opArgs(mock.callsTo('builds')[0], 'setHeader')).toEqual(['x-build-id', 'b1'])
    expect(opArgs(mock.callsTo('builds')[1], 'setHeader')).toEqual(['x-build-id', 'b2'])
    expect(header('build_comments')).toEqual(['x-build-id', 'b3'])
    expect(header('build_snapshots')).toEqual(['x-build-id', 'b4'])
  })

  it('a listing never sends it (the community list cannot reveal unlisted builds)', async () => {
    await fetchPublicBuilds({ sort: 'recent', page: 0 })
    expect(header('builds')).toBeUndefined()
  })

  it('notifications keep build_id, so an unreadable build can still be opened by id', async () => {
    mock.on('notifications', { data: [] })
    await fetchNotifications('u1')
    expect(String(opArgs(mock.callsTo('notifications')[0], 'select')?.[0])).toMatch(/\bbuild_id\b/)
  })
})

describe('collections: someone else\'s unlisted build', () => {
  const entry = (id: string, visibility: string, user_id: string) => ({ position: 1, added_at: '', builds: { id, visibility, user_id, name: id, snapshot: snap() } })
  const collection = { id: 'c1', user_id: 'owner', name: 'C', description: null, is_public: true, updated_at: '', profiles: null, visible: [], entries: [entry('u', 'unlisted', 'x')] }

  it('shows it to the collection owner, who added it from its link', async () => {
    mock.on('collections', { data: collection })
    const { data } = await fetchCollection('c1', 'owner')
    expect(data?.builds.map(b => b.id)).toEqual(['u'])
  })

  it('never shows it to visitors of the public collection', async () => {
    mock.on('collections', { data: collection })
    const { data } = await fetchCollection('c1', 'visitor')
    expect(data?.builds).toEqual([])
  })
})

describe('moderation RPCs', () => {
  it('restore goes through moderate_content', async () => {
    await moderateContent('build', 'b1', 'restore')
    expect(mock.client.rpc).toHaveBeenCalledWith('moderate_content', { p_kind: 'build', p_target: 'b1', p_action: 'restore' })
  })

  it('featuring calls set_build_featured and reports a refusal', async () => {
    mock.client.rpc.mockResolvedValueOnce({ data: null, error: { message: 'not_allowed' } } as never)
    await expect(setBuildFeatured('b1', true)).resolves.toEqual({ error: 'not_allowed' })
    expect(mock.client.rpc).toHaveBeenCalledWith('set_build_featured', { p_build: 'b1', p_featured: true })
  })
})

describe('build language', () => {
  const base = { name: 'N', visibility: 'public' as const, classSlug: 'iop', gender: 'male' as const, level: 200, gameVersion: '3.8.0.0', snapshot: snap() }

  it('reads the language on list and detail rows', async () => {
    mock.on('builds', { data: [] })
    await fetchPublicBuilds({ sort: 'recent', page: 0 })
    await fetchBuildById('b1')
    for (const call of mock.callsTo('builds')) expect(opArgs(call, 'select')?.[0]).toContain('language')
  })

  it('filters Explore by language only when one is picked', async () => {
    mock.on('builds', { data: [], count: 0 })
    await fetchPublicBuilds({ sort: 'recent', page: 0, language: 'fr' })
    await fetchPublicBuilds({ sort: 'recent', page: 0, language: null })
    const [filtered, open] = mock.callsTo('builds')
    expect(filtered.ops).toContainEqual(['eq', ['language', 'fr']])
    expect(open.ops.some(([name, args]) => name === 'eq' && (args as unknown[])[0] === 'language')).toBe(false)
  })

  it('sends the language when publishing and updating, and leaves it out when not given', async () => {
    mock.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } } as never)
    mock.on('builds', { data: { id: 'b1', slug: 'build' } }, 'insert')
    mock.on('builds', { data: [{ id: 'b1' }] }, 'update')
    await publishBuild({ ...base, language: 'pt' })
    await updateBuild('b1', { ...base, language: 'es' })
    await updateBuild('b1', base)
    const [insert, update, untouched] = mock.callsTo('builds')
    expect(opArgs(insert, 'insert')?.[0]).toMatchObject({ language: 'pt' })
    expect(opArgs(update, 'update')?.[0]).toMatchObject({ language: 'es' })
    expect(opArgs(untouched, 'update')?.[0]).not.toHaveProperty('language')
  })

  it('still publishes and reads while the language column is missing', async () => {
    const missing = { code: 'PGRST204', message: "Could not find the 'language' column of 'builds' in the schema cache" }
    mock.client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } } as never)
    mock.on('builds', call => ('language' in (opArgs(call, 'insert')?.[0] as object) ? { error: missing } : { data: { id: 'b1', slug: 'build' } }), 'insert')
    expect(await publishBuild({ ...base, language: 'fr' })).toEqual({ data: { id: 'b1', slug: 'build' }, error: null })
    expect(opArgs(mock.callsTo('builds')[1], 'insert')?.[0]).not.toHaveProperty('language')
    mock.on('builds', call => String(opArgs(call, 'select')?.[0]).includes('language')
      ? { error: { code: '42703', message: 'column builds.language does not exist' } }
      : { data: [{ id: 'b1', e: [] }], count: 1 })
    expect((await fetchPublicBuilds({ sort: 'recent', page: 0 })).error).toBeNull()
  })
})

describe('pinned build', () => {
  it('reads the pin with the public profile', async () => {
    mock.on('profiles', { data: { id: 'u1', username: 'tinta', pinned_build_id: 'b1' } })
    await expect(fetchProfileByUsername('tinta')).resolves.toMatchObject({ data: { pinned_build_id: 'b1' } })
    expect(String(opArgs(mock.callsTo('profiles')[0], 'select')?.[0])).toContain('pinned_build_id')
  })

  it('reads the card through the link header, only for the owner\'s public or unlisted build', async () => {
    mock.on('builds', { data: { id: 'b1', class_slug: 'iop', level: 200, gender: 'male', visibility: 'unlisted', e: [1], profiles: null } })
    const card = await fetchPinnedBuild('b1', 'u1')
    expect(card).toMatchObject({ id: 'b1', visibility: 'unlisted' })
    expect(card?.snapshot.e[0]).toBe(1)
    const call = mock.callsTo('builds')[0]
    expect(opArgs(call, 'setHeader')).toEqual([BUILD_LINK_HEADER, 'b1'])
    expect(call.ops).toContainEqual(['eq', ['id', 'b1']])
    expect(call.ops).toContainEqual(['eq', ['user_id', 'u1']])
    expect(call.ops).toContainEqual(['in', ['visibility', ['public', 'unlisted']]])
  })

  it('is null when the build is gone, private or the read fails', async () => {
    mock.on('builds', { data: null })
    await expect(fetchPinnedBuild('b1', 'u1')).resolves.toBeNull()
    mock.on('builds', { error: { message: 'offline' } })
    await expect(fetchPinnedBuild('b1', 'u1')).resolves.toBeNull()
    supabaseState.get = () => Promise.reject(new Error('chunk failed'))
    await expect(fetchPinnedBuild('b1', 'u1')).resolves.toBeNull()
  })
})
